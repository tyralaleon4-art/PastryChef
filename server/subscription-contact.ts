import type { Express } from "express";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { subscriptionRequests as requests } from "@shared/schema";
import { requireAuth, requireAdmin, requireSubscription } from "./auth";
import { storage } from "./storage";
import { db } from "./db";

// This narrow channel remains available to locked accounts. No access changes here.
export function registerSubscriptionContact(app: Express, database = db) {
  const path = "/api/auth/subscription-request";
  app.use(path, requireAuth, async (req, res, next) => {
    try {
      const account = await storage.getUser(req.session.userId!);
      if (!account || account.role !== "user") return res.sendStatus(403);
      next();
    } catch (error) {
      next(error);
    }
  });
  app.get(path, async (req, res, next) => {
    try {
      const [row] = await database
        .select()
        .from(requests)
        .where(eq(requests.userId, req.session.userId!));
      res.json(row ?? null);
    } catch (error) {
      next(error);
    }
  });
  const text = z.string().trim().min(1).max(500);
  app.post(path, async (req, res, next) => {
    const parsed = text.safeParse(req.body?.message);
    if (!parsed.success) return res.sendStatus(400);
    try {
      const [row] = await database
        .insert(requests)
        .values({ userId: req.session.userId!, message: parsed.data })
        .onConflictDoUpdate({
          target: requests.userId,
          set: {
            message: parsed.data,
            reply: null,
            createdAt: sql`now()`,
            requestId: sql`gen_random_uuid()`,
          },
          setWhere: isNotNull(requests.reply),
        })
        .returning();
      if (!row) return res.sendStatus(409);
      res.status(201).json(row);
    } catch (error) {
      next(error);
    }
  });
  const inbox = "/api/admin/subscription-requests";
  app.use(inbox, requireSubscription, requireAdmin, (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  app.get(inbox, async (_req, res, next) => {
    try {
      res.json(
        await database
          .select()
          .from(requests)
          .where(isNull(requests.reply))
          .orderBy(requests.createdAt),
      );
    } catch (error) {
      next(error);
    }
  });
  app.post(inbox + "/:id", async (req, res, next) => {
    const reply = text.safeParse(req.body?.reply);
    if (!reply.success) return res.sendStatus(400);
    try {
      const [row] = await database
        .update(requests)
        .set({ reply: reply.data })
        .where(
          and(eq(requests.requestId, req.params.id), isNull(requests.reply)),
        )
        .returning();
      res.sendStatus(row ? 204 : 409);
    } catch (error) {
      next(error);
    }
  });
}
