import { randomUUID } from "node:crypto";
import { eq, and, inArray, sql } from "drizzle-orm";
import {
  ingredients,
  recipes,
  recipeIngredients,
  recipeSubrecipes,
} from "@shared/schema";
import { normalizeIngredientText as norm } from "@shared/ingredient-similarity";
import type { BaseItem, Gift, GiftPart, StarterKit } from "@shared/starter";
import { starterIngredients } from "./starter-catalog";
import type { db } from "./db";
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export class KitError extends Error {}
export const signature = (i: Pick<BaseItem, "name" | "unit">) =>
  `${norm(i.name)}|${norm(i.unit)}`;
export function defaults(): StarterKit {
  return {
    items: starterIngredients.map((i, n) => ({
      id: `base-${n}`,
      name: i.name,
      category: i.category_id,
      unit: i.unit,
      price: i.cost_per_unit,
      weight: i.weight_per_piece_g ?? null,
      allergens: i.allergens,
    })),
    gifts: [],
  };
}
export async function readKit(tx: Tx) {
  const [row] = (
    await tx.execute<{ version: number; document: StarterKit }>(
      sql`SELECT version,document FROM starter_kit WHERE id=1`,
    )
  ).rows;
  return row ?? { version: 0, document: defaults() };
}
// Explicit allowlist. Never put prices, suppliers, private notes, photos or public links into a gift.
export async function snapshot(
  tx: Tx,
  owner: string,
  id: string,
): Promise<Gift> {
  const all = await tx
    .select({
      id: recipes.id,
      name: recipes.name,
      description: recipes.description,
      servings: recipes.servings,
      instructions: recipes.instructions,
      totalYieldGrams: recipes.totalYieldGrams,
    })
    .from(recipes)
    .where(and(eq(recipes.userId, owner), eq(recipes.isActive, true)));
  const source = new Map(all.map((r) => [r.id, r]));
  if (!source.has(id)) throw new KitError("source");
  const links = await tx
    .select()
    .from(recipeSubrecipes)
    .where(inArray(recipeSubrecipes.parentRecipeId, Array.from(source.keys())));
  const sorted = new Set<string>(),
    visiting = new Set<string>();
  function visit(key: string) {
    if (sorted.has(key)) return;
    if (visiting.has(key) || !source.has(key) || visiting.size > 50)
      throw new KitError("source");
    visiting.add(key);
    for (const l of links) if (l.parentRecipeId === key) visit(l.childRecipeId);
    visiting.delete(key);
    sorted.add(key);
  }
  visit(id);
  const lines = await tx
    .select()
    .from(recipeIngredients)
    .where(inArray(recipeIngredients.recipeId, Array.from(sorted)));
  const stock = await tx
    .select({
      id: ingredients.id,
      name: ingredients.name,
      unit: ingredients.unit,
      weight: ingredients.weightPerPieceG,
      allergens: ingredients.allergens,
    })
    .from(ingredients)
    .where(
      and(
        eq(ingredients.userId, owner),
        inArray(
          ingredients.id,
          lines.map((l) => l.ingredientId),
        ),
      ),
    );
  const parts: GiftPart[] = Array.from(sorted).map((key) => {
    const r = source.get(key)!;
    return {
      ...r,
      instructions: r.instructions ?? [],
      children: links
        .filter((l) => l.parentRecipeId === key)
        .map((l) => ({
          id: l.childRecipeId,
          quantity: l.quantity,
          unit: l.unit,
        })),
      lines: lines
        .filter((l) => l.recipeId === key)
        .map((l) => {
          const i = stock.find((i) => i.id === l.ingredientId);
          if (!i) throw new KitError("source");
          return {
            quantity: l.quantity,
            unit: l.unit,
            item: {
              id: `ingredient-${i.id}`,
              name: i.name,
              category: "Pastry Pro",
              unit: i.unit,
              price: 0,
              weight: i.weight ? Number(i.weight) : null,
              allergens: i.allergens ?? [],
            },
          };
        }),
    };
  });
  return { id, name: source.get(id)!.name, parts, auto: false };
}
export async function saveKit(tx: Tx, doc: StarterKit, version: number) {
  if (new Set(doc.items.map(signature)).size !== doc.items.length)
    throw new KitError("duplicate");
  const result =
    await tx.execute(sql`INSERT INTO starter_kit(id,document,version) VALUES(1,${JSON.stringify(doc)}::jsonb,1)
 ON CONFLICT(id) DO UPDATE SET document=excluded.document,version=starter_kit.version+1 WHERE starter_kit.version=${version} RETURNING version`);
  if (!result.rows.length) throw new KitError("stale");
}
export const uid = () => randomUUID() as string;
