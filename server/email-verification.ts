import { createHmac, timingSafeEqual } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { users, type User } from "@shared/schema";
import { emailConfirmed } from "@shared/email";
import { requireAuth } from "./auth";
import { createRateLimiter } from "./rate-limit";
import { appUrl, mailReady, sendMail, verifyMail, welcomeMail } from "./mail";

const lifetime = 48 * 60 * 60 * 1000;
// Signed and bound to the address: nothing to store, and an email change kills the link.
const sign = (id: string, email: string, until: number) =>
  createHmac("sha256", process.env.SESSION_SECRET || "dev-only-secret")
    .update(`verify-email\n${id}\n${email}\n${until}`).digest("base64url");
const normal = (email: string) => email.trim().toLowerCase();

export function verificationToken(user: { id: string; email: string }, now = Date.now()) {
  const until = now + lifetime;
  return `${user.id}.${until}.${sign(user.id, normal(user.email), until)}`;
}

export function sendVerification(user: User, pl: boolean) {
  if (!user.email || user.role === "demo" || emailConfirmed(user)) return Promise.resolve(false);
  const url = `${appUrl()}/verify-email?lang=${pl ? "pl" : "en"}#${verificationToken({ id: user.id, email: user.email })}`;
  return sendMail(user.email, verifyMail(url, pl), pl);
}

export async function verifyEmail(token: string, now = Date.now()) {
  const [id, expires, signature = ""] = token.split(".");
  const until = Number(expires);
  if (!id || !(until > now)) return null;
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!user?.email) return null;
  const expected = Buffer.from(sign(id, normal(user.email), until));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const first = !user.verifiedEmail;
  await db.update(users).set({ verifiedEmail: normal(user.email) }).where(eq(users.id, id));
  return { user, first };
}

export function registerEmailVerification(app: Express) {
  const limit = (max: number) => createRateLimiter({
    windowMs: 15 * 60 * 1000, max,
    keyGenerator: (req) => req.session?.userId || req.ip || "unknown",
    message: "Too many attempts",
  });
  app.post("/api/auth/verify-email", limit(20), async (req, res) => {
    const input = z.string().min(20).max(200).safeParse(req.body?.token);
    if (!input.success) return res.sendStatus(400);
    try {
      const result = await verifyEmail(input.data);
      if (!result) return res.sendStatus(410);
      res.sendStatus(204);
      const { user, first } = result;
      const pl = user.language !== "en";
      if (first) void sendMail(user.email!, welcomeMail(pl), pl, `welcome:${user.id}`);
    } catch {
      res.sendStatus(500);
    }
  });
  app.post("/api/auth/resend-verification", requireAuth, limit(3), async (req, res) => {
    if (!mailReady()) return res.sendStatus(503);
    try {
      const [user] = await db.select().from(users).where(eq(users.id, req.session.userId!));
      if (!user?.email || emailConfirmed(user)) return res.sendStatus(409);
      res.sendStatus((await sendVerification(user, user.language !== "en")) ? 204 : 503);
    } catch {
      res.sendStatus(500);
    }
  });
}
