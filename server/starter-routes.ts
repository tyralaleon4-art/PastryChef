import type { Express } from "express";
import { createHash } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { users, recipes } from "@shared/schema";
import { normalizeIngredientText as norm } from "@shared/ingredient-similarity";
import { requireAdmin } from "./auth";
import { db } from "./db";
import { deliver } from "./starter-delivery";
import { readKit, saveKit, snapshot, KitError, uid } from "./starter-kit";
const name = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .refine((v) => !!norm(v));
const item = z.object({
  id: z.string().max(80),
  name,
  category: name,
  price: z.number().finite().min(0).max(999999),
  unit: z.enum(["kg", "szt"]),
  weight: z.number().min(0.001).max(999999).nullable(),
  allergens: z.array(z.string().trim().min(1).max(65)).max(30),
});
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("item"), item }),
  z.object({ action: z.literal("remove"), id: name }),
  z.object({ action: z.literal("category"), from: name, to: name }),
  z.object({
    action: z.literal("gift"),
    id: name,
    stamp: z.string().optional(),
  }),
  z.object({ action: z.literal("auto"), id: name, auto: z.boolean() }),
  z.object({ action: z.literal("withdraw"), id: name }),
  z.object({
    action: z.literal("deliver"),
    target: name,
    base: z.boolean(),
    gifts: z.array(name),
    stamp: z.string().optional(),
  }),
]);
const digest = (v: unknown) =>
  createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function registerStarter(app: Express) {
  const path = "/api/admin/starter";
  app.use(path, requireAdmin, (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });
  app.get(path, async (req, res, next) => {
    try {
      const result = await db.transaction(async (tx) => {
        const { version, document } = await readKit(tx);
        const sources = await tx
          .select({ id: recipes.id, name: recipes.name })
          .from(recipes)
          .where(
            and(
              eq(recipes.userId, req.session.userId!),
              eq(recipes.isActive, true),
            ),
          )
          .orderBy(asc(recipes.name));
        const targets = await tx
          .select({ id: users.id, username: users.username, role: users.role })
          .from(users)
          .orderBy(asc(users.username));
        return { version, ...document, sources, targets };
      });
      res.json(result);
    } catch (e) {
      next(e);
    }
  });
  app.post(path, async (req, res, next) => {
    try {
      const parsed = input.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ code: "invalid" });
      const op = parsed.data;
      const result = await db.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(3784177)`);
        const { version, document: kit } = await readKit(tx);
        if (req.body.version !== version) throw new KitError("stale");
        if (op.action === "deliver") {
          if (!op.base && !op.gifts.length) throw new KitError("invalid");
          const gifts = kit.gifts.filter((g) => op.gifts.includes(g.id));
          if (gifts.length !== op.gifts.length) throw new KitError("stale");
          if (op.stamp)
            await tx.execute(
              sql`LOCK TABLE ingredients,ingredient_categories,recipes,categories,starter_copies IN SHARE ROW EXCLUSIVE MODE`,
            );
          const targets = await tx
            .select({
              id: users.id,
              username: users.username,
              role: users.role,
            })
            .from(users)
            .where(
              op.target === "all"
                ? eq(users.role, "user")
                : eq(users.id, op.target),
            )
            .orderBy(asc(users.id));
          if (!targets.length) throw new KitError("empty");
          if (gifts.length && targets.some((t) => t.role === "demo"))
            throw new KitError("demo");
          const rows = await deliver(tx, targets, kit, op.base, gifts, false);
          const stamp = digest([version, op.base, op.gifts, targets, rows]);
          if (!op.stamp) return { stamp, rows };
          if (op.stamp !== stamp) throw new KitError("stale");
          await deliver(tx, targets, kit, op.base, gifts, true);
          return { rows };
        }
        if (op.action === "item") {
          const entry = {
            ...op.item,
            id: op.item.id || uid(),
            weight: op.item.unit === "kg" ? null : op.item.weight,
          };
          if (!op.item.id) kit.items.push(entry);
          else {
            const index = kit.items.findIndex((i) => i.id === entry.id);
            if (index < 0) throw new KitError("stale");
            kit.items[index] = entry;
          }
        } else if (op.action === "category") {
          for (const i of kit.items)
            if (i.category === op.from) i.category = op.to;
        } else if (op.action === "remove")
          kit.items = kit.items.filter((i) => i.id !== op.id);
        else if (op.action === "gift") {
          const gift = await snapshot(tx, req.session.userId!, op.id);
          const stamp = digest(gift);
          if (!op.stamp) return { gift, stamp };
          if (stamp !== op.stamp) throw new KitError("stale");
          if (
            kit.gifts.some(
              (g) => norm(g.name) === norm(gift.name) || g.id === op.id,
            )
          )
            throw new KitError("duplicate");
          kit.gifts.push(gift);
        } else if (op.action === "withdraw")
          kit.gifts = kit.gifts.filter((g) => g.id !== op.id);
        else {
          const g = kit.gifts.find((g) => g.id === op.id);
          if (!g) throw new KitError("stale");
          g.auto = op.auto;
        }
        await saveKit(tx, kit, version);
        return { saved: true };
      });
      res.json(result);
    } catch (e) {
      if (e instanceof KitError)
        return res.status(409).json({ code: e.message });
      next(e);
    }
  });
}
