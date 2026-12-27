import {sandboxOrigin} from "./stripeClient";
import { type Express } from "express";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import {
  accessHistory,
  users,
  notices,
  type User,
  type InsertUser,
} from "@shared/schema";
import { accessExpired } from "@shared/subscription";
import { requireAdmin, requireAuth } from "./auth";
import { db } from "./db";
import { z } from "zod";
export function accessSnapshot({
  role,
  accessKind,
  subscriptionStatus,
  subscriptionExpiresAt,
}: User) {
  return { role, accessKind, subscriptionStatus, subscriptionExpiresAt };
}
export async function changeAccess(
  actor: string,
  target: string,
  patch: Partial<InsertUser> | null,
) {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, target))
      .for("update");
    if (!user || user.role === "demo") return;
    const before = accessSnapshot(user);
    if (!patch) {
      if(sandboxOrigin() && (await tx.execute(sql`SELECT to_regclass('public.sandbox_agreements') AS present`)).rows[0]?.present){
        const active=await tx.execute(sql`SELECT id FROM sandbox_agreements WHERE user_id=${target} AND closed_at IS NULL LIMIT 1`);
        if(active.rows.length)throw Error("OPEN_BILLING");
        await tx.execute(sql`DELETE FROM sandbox_agreements WHERE user_id=${target} AND closed_at IS NOT NULL`);
      }
      await tx.delete(users).where(eq(users.id, target));
      await tx.insert(accessHistory).values({ actor, target, before });
      return user;
    }
    const next = { ...user, ...patch };
    if (next.role !== "user" || next.subscriptionStatus !== "active")
      patch.accessKind = "standard";
    const converted =
      !!user.trialStartedAt &&
      !user.convertedAt &&
      next.role === "user" &&
      next.subscriptionStatus === "active" &&
      next.accessKind === "paid" &&
      !accessExpired(next);
    const [updated] = await tx
      .update(users)
      .set({ ...patch, ...(converted ? { convertedAt: new Date() } : {}) })
      .where(eq(users.id, target))
      .returning();
    const after = accessSnapshot(updated);
    if (JSON.stringify(before) !== JSON.stringify(after))
      await tx.insert(accessHistory).values({ actor, target, before, after });
    return updated;
  });
}
export function registerOwner(app: Express) {
  app.get(
    "/api/admin/access-history/:id",
    requireAdmin,
    async (req, res, next) => {
      try {
        res.json(
          await db
            .select()
            .from(accessHistory)
            .where(eq(accessHistory.target, req.params.id))
            .orderBy(desc(accessHistory.createdAt)),
        );
      } catch (e) {
        next(e);
      }
    },
  );
  app.get("/api/notice", requireAuth, async (req, res, next) => {
    if (req.session.userRole === "demo") return res.json(null);
    try {
      const [notice] = await db
        .select({
          id: notices.id,
          body: notices.body,
          expiresAt: notices.expiresAt,
        })
        .from(notices)
        .where(gt(notices.expiresAt, sql`now()`))
        .limit(1);
      res.set("Cache-Control", "private,no-store").json(notice ?? null);
    } catch (e) {
      next(e);
    }
  });
  app.put("/api/admin/notice", requireAdmin, async (req, res, next) => {
    const input = z
      .object({
        body: z.string().trim().min(1).max(500),
        expiresAt: z
          .string()
          .datetime()
          .transform((v) => new Date(v))
          .refine((v) => v.getTime() > Date.now()),
      })
      .nullable()
      .safeParse(req.body?.withdraw === true ? null : req.body);
    if (!input.success) return res.sendStatus(400);
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(3784167)`);
        await tx
          .update(notices)
          .set({ expiresAt: new Date() })
          .where(gt(notices.expiresAt, sql`now()`));
        if (input.data)
          await tx
            .insert(notices)
            .values({ ...input.data, actor: req.session.userId! });
      });
      res.sendStatus(204);
    } catch (e) {
      next(e);
    }
  });
}
