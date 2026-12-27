import { createHash, randomBytes } from "node:crypto";
import type { Express } from "express";
import { z } from "zod";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "./db";
import { passwordResets, users } from "@shared/schema";
import { emailConfirmed } from "@shared/email";
import { hashPassword } from "./auth";
import { createRateLimiter } from "./rate-limit";
import { appUrl, mailReady, passwordChangedMail, sendMail } from "./mail";

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
// Any later password or email change makes an outstanding link useless.
const fingerprint = (u: { email: string | null; password: string }) =>
  sha(`${u.email?.trim().toLowerCase()}\n${u.password}`);
const lifetime = 60 * 60 * 1000;

export async function requestReset(email: string, pl: boolean) {
  const accounts = await db.select().from(users)
    .where(sql`lower(trim(${users.email})) = ${email}`).limit(3);
  for (const user of accounts) {
    if (user.role === "demo" || !emailConfirmed(user)) continue;
    const [recent] = await db.select().from(passwordResets).where(and(
      eq(passwordResets.userId, user.id),
      gt(passwordResets.expiresAt, new Date(Date.now() + lifetime - 2 * 60 * 1000)),
    ));
    if (recent) continue;
    const token = randomBytes(32).toString("base64url");
    await db.delete(passwordResets).where(eq(passwordResets.userId, user.id));
    await db.insert(passwordResets).values({
      tokenHash: sha(token), userId: user.id, fingerprint: fingerprint(user),
      expiresAt: new Date(Date.now() + lifetime),
    });
    const sent = await sendMail(user.email!, {
      subject: pl ? "Ustaw nowe hasło do Pastry Pro" : "Set a new Pastry Pro password",
      lines: pl
        ? [`Login do Twojego konta: ${user.username}`, "Link działa przez godzinę i tylko raz.", "Jeśli to nie Ty prosiłeś o zmianę, zignoruj tę wiadomość. Hasło pozostaje bez zmian."]
        : [`Your username: ${user.username}`, "The link works once, for one hour.", "If you did not ask for this, ignore this message. Your password stays the same."],
      // The token sits after '#', so it never reaches server or proxy logs.
      button: { label: pl ? "Ustaw nowe hasło" : "Set new password", url: `${appUrl()}/reset-password?lang=${pl ? "pl" : "en"}#${token}` },
    }, pl);
    if (!sent) await db.delete(passwordResets).where(eq(passwordResets.userId, user.id));
  }
}

export async function resetPassword(token: string, password: string) {
  const hash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const [link] = await tx.delete(passwordResets).where(and(
      eq(passwordResets.tokenHash, sha(token)), gt(passwordResets.expiresAt, new Date()),
    )).returning();
    if (!link) return null;
    const [user] = await tx.select().from(users).where(eq(users.id, link.userId)).for("update");
    if (!user || fingerprint(user) !== link.fingerprint) return null;
    await tx.update(users).set({ password: hash }).where(eq(users.id, user.id));
    await tx.execute(sql`delete from session where sess->>'userId' = ${user.id}`);
    return user;
  });
}

export function registerPasswordReset(app: Express) {
  const limit = (max: number) => createRateLimiter({
    windowMs: 15 * 60 * 1000, max,
    keyGenerator: (req) => req.ip || "unknown",
    message: "Too many attempts",
  });
  app.post("/api/auth/forgot-password", limit(5), (req, res) => {
    const input = z.object({
      email: z.string().trim().toLowerCase().email().max(254),
      language: z.enum(["pl", "en"]),
    }).safeParse(req.body);
    if (!input.success) return res.sendStatus(400);
    if (!mailReady()) return res.sendStatus(503);
    // Same answer and timing whether or not the account exists.
    res.sendStatus(202);
    void requestReset(input.data.email, input.data.language === "pl")
      .catch(() => console.error("[mail] reset request failed"));
  });
  app.post("/api/auth/reset-password", limit(10), async (req, res) => {
    const input = z.object({
      token: z.string().min(20).max(100),
      password: z.string().min(6).refine((v) => Buffer.byteLength(v) <= 72 && !!v.trim()),
    }).safeParse(req.body);
    if (!input.success) return res.sendStatus(400);
    try {
      const user = await resetPassword(input.data.token, input.data.password);
      if (!user) return res.sendStatus(410);
      res.sendStatus(204);
      const pl = user.language !== "en";
      void sendMail(user.email!, passwordChangedMail(pl), pl);
    } catch {
      res.sendStatus(500);
    }
  });
}
