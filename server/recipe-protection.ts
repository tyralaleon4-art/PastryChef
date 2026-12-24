import type { Express } from "express";
import { randomUUID } from "node:crypto";
import { and, eq, desc, sql, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  recipes,
  recipeDrafts,
  recipeIngredients,
  recipeSubrecipes,
  ingredients,
  ingredientCategories,
  categories,
} from "@shared/schema";
import { recipeDraft } from "@shared/recipe-draft";
import { db } from "./db";
import { requireAuth } from "./auth";

const restorable = (owner: string) =>
  and(
    eq(recipes.userId, owner),
    eq(recipes.isActive, false),
    sql`${recipes.deletedAt} > now() - interval '720 hours'`,
  );
const draftSchema = z.object({
  revision: z.string().uuid().nullable(),
  data: recipeDraft,
});
export function registerRecipeProtection(app: Express, database = db) {
  app.use("/api/recipe-data", requireAuth, (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (req.session.userRole === "demo") return res.sendStatus(403);
    next();
  });
  app.get("/api/recipe-data/trash", async (req, res) => {
    try {
      res.json(
        await database
          .select({
            id: recipes.id,
            name: recipes.name,
            deletedAt: recipes.deletedAt,
            until: sql`(${recipes.deletedAt}+interval '720 hours')`,
          })
          .from(recipes)
          .where(restorable(req.session.userId!))
          .orderBy(desc(recipes.deletedAt)),
      );
    } catch {
      res.sendStatus(500);
    }
  });
  app.post("/api/recipe-data/trash/:id/restore", async (req, res) => {
    try {
      const [restored] = await database
        .update(recipes)
        .set({
          isActive: true,
          deletedAt: null,
          updatedAt: new Date(),
          publicShareToken: null,
        })
        .where(
          and(eq(recipes.id, req.params.id), restorable(req.session.userId!)),
        )
        .returning({ id: recipes.id });
      res.sendStatus(restored ? 204 : 404);
    } catch {
      res.sendStatus(500);
    }
  });
  app.get("/api/recipe-data/export", async (req, res) => {
    const owner = req.session.userId!;
    try {
      const data = await database.transaction(
        async (tx) => {
          const owned = tx
            .select({ id: recipes.id })
            .from(recipes)
            .where(eq(recipes.userId, owner));
          const catalog = tx
            .select({ id: ingredients.id })
            .from(ingredients)
            .where(eq(ingredients.userId, owner));
          const rows = await tx
            .select()
            .from(recipes)
            .where(eq(recipes.userId, owner));
          return {
            version: 1,
            exportedAt: new Date(),
            currency: "PLN",
            recipes: rows.map(({ publicShareToken, ...fields }) => fields),
            categories: await tx
              .select()
              .from(categories)
              .where(eq(categories.userId, owner)),
            ingredientCategories: await tx
              .select()
              .from(ingredientCategories)
              .where(eq(ingredientCategories.userId, owner)),
            ingredients: await tx
              .select()
              .from(ingredients)
              .where(eq(ingredients.userId, owner)),
            recipeIngredients: await tx
              .select()
              .from(recipeIngredients)
              .where(
                and(
                  inArray(recipeIngredients.recipeId, owned),
                  inArray(recipeIngredients.ingredientId, catalog),
                ),
              ),
            recipeSubrecipes: await tx
              .select()
              .from(recipeSubrecipes)
              .where(
                and(
                  inArray(recipeSubrecipes.parentRecipeId, owned),
                  inArray(recipeSubrecipes.childRecipeId, owned),
                ),
              ),
          };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );
      res.attachment("Pastry-Pro.json").json(data);
    } catch {
      res.sendStatus(500);
    }
  });
  const path = "/api/recipe-data/drafts/:key";
  app.use(path, (req, res, next) => {
    if (req.get("X-Draft-Owner") !== req.session.userId)
      return res.sendStatus(403);
    next();
  });
  const match = (userId: string, key: string) =>
    and(eq(recipeDrafts.userId, userId), eq(recipeDrafts.draftKey, key));
  app.get(path, async (req, res) => {
    try {
      const [row] = await database
        .select()
        .from(recipeDrafts)
        .where(match(req.session.userId!, req.params.key));
      res.json(row?.content ?? null);
    } catch {
      res.sendStatus(500);
    }
  });
  app.put(path, async (req, res) => {
    const parsed = draftSchema.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    const userId = req.session.userId!,
      draftKey = req.params.key;
    const content = { revision: randomUUID(), data: parsed.data.data };
    try {
      if (draftKey !== "new") {
        const [owned] = await database
          .select({ id: recipes.id })
          .from(recipes)
          .where(
            and(
              eq(recipes.userId, userId),
              eq(recipes.id, draftKey),
              eq(recipes.isActive, true),
            ),
          );
        if (!owned) return res.sendStatus(404);
      }
      const [result] =
        parsed.data.revision === null
          ? await database
              .insert(recipeDrafts)
              .values({ userId, draftKey, content })
              .onConflictDoNothing()
              .returning()
          : await database
              .update(recipeDrafts)
              .set({ content, updatedAt: new Date() })
              .where(
                and(
                  match(userId, draftKey),
                  sql`${recipeDrafts.content}->>'revision' = ${parsed.data.revision}`,
                ),
              )
              .returning();
      if (!result) return res.sendStatus(409);
      res.json({ revision: content.revision });
    } catch {
      res.sendStatus(500);
    }
  });
  app.delete(path, async (req, res) => {
    if (typeof req.query.revision !== "string") return res.sendStatus(400);
    try {
      const result = await database
        .delete(recipeDrafts)
        .where(
          and(
            match(req.session.userId!, req.params.key),
            sql`${recipeDrafts.content}->>'revision' = ${req.query.revision}`,
          ),
        );
      res.sendStatus(result.rowCount ? 204 : 409);
    } catch {
      res.sendStatus(500);
    }
  });
}
