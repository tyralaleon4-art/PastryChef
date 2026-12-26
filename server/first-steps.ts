import { type Express } from "express";
import { z } from "zod";
import { eq, and } from "drizzle-orm";
import { db } from "./db";
import { ingredients, recipes, setupFlags } from "@shared/schema";
import { steps, type Progress } from "@shared/first-steps";
import { requireAuth } from "./auth";
const id = z.string().min(1).max(100);
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("hide"), value: z.boolean() }).strict(),
  z
    .object({
      action: z.literal("skip"),
      step: z.enum(steps),
      value: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal("prices"),
      id,
      price: z.number().finite().nonnegative(),
    })
    .strict(),
  z
    .object({
      action: z.literal("quote"),
      id,
      net: z.number().finite().positive(),
    })
    .strict(),
]);
export function registerFirstSteps(app: Express) {
  app.use("/api/first-steps", requireAuth, (req, res, next) => {
    res.set("Cache-Control", "private,no-store");
    if (req.session.userRole === "demo") return res.sendStatus(403);
    if (req.get("X-Account") && req.get("X-Account") !== req.session.userId)
      return res.sendStatus(409);
    next();
  });
  app.get("/api/first-steps", async (req, res, next) => {
    try {
      const rows = await db
        .select()
        .from(setupFlags)
        .where(eq(setupFlags.userId, req.session.userId!));
      const flags = new Set(rows.map((r) => r.flag));
      res.json({
        hidden: flags.has("hidden"),
        prices: flags.has("prices"),
        quote: flags.has("quote"),
        skipped: steps.filter((s) => flags.has("skip:" + s)),
      } satisfies Progress);
    } catch (e) {
      next(e);
    }
  });
  app.patch("/api/first-steps", async (req, res, next) => {
    const parsed = input.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    const a = parsed.data,
      userId = req.session.userId!;
    try {
      if (a.action === "prices") {
        const [item] = await db
          .select({ price: ingredients.costPerUnit })
          .from(ingredients)
          .where(and(eq(ingredients.userId, userId), eq(ingredients.id, a.id)));
        if (!item || Number(item.price) !== a.price) return res.sendStatus(409);
      }
      if (a.action === "quote") {
        const [recipe] = await db
          .select({ id: recipes.id })
          .from(recipes)
          .where(
            and(
              eq(recipes.userId, userId),
              eq(recipes.id, a.id),
              eq(recipes.isActive, true),
            ),
          );
        if (!recipe) return res.sendStatus(409);
      }
      const flag =
        a.action === "hide"
          ? "hidden"
          : a.action === "skip"
            ? "skip:" + a.step
            : a.action;
      if ("value" in a && !a.value)
        await db
          .delete(setupFlags)
          .where(and(eq(setupFlags.userId, userId), eq(setupFlags.flag, flag)));
      else
        await db
          .insert(setupFlags)
          .values({ userId, flag })
          .onConflictDoNothing();
      res.sendStatus(204);
    } catch (e) {
      next(e);
    }
  });
}
