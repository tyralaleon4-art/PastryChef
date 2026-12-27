import { eq, and, inArray, sql } from "drizzle-orm";
import {
  ingredients,
  ingredientCategories,
  categories,
  recipes,
  recipeIngredients,
  recipeSubrecipes,
  starterCopies,
} from "@shared/schema";
import { normalizeIngredientText as norm } from "@shared/ingredient-similarity";
import type { BaseItem, Gift, StarterKit, Summary } from "@shared/starter";
import { signature, uid, type Tx, readKit } from "./starter-kit";

type Account = { id: string; username: string };
export async function deliver(
  tx: Tx,
  accounts: Account[],
  kit: StarterKit,
  includeBase: boolean,
  gifts: Gift[],
  apply: boolean,
  fresh = false,
) {
  const ids = accounts.map((a) => a.id);
  const stock = fresh
    ? []
    : await tx
        .select({
          userId: ingredients.userId,
          id: ingredients.id,
          name: ingredients.name,
          unit: ingredients.unit,
          allergens: ingredients.allergens,
        })
        .from(ingredients)
        .where(inArray(ingredients.userId, ids));
  const groups = fresh
    ? []
    : await tx
        .select()
        .from(ingredientCategories)
        .where(inArray(ingredientCategories.userId, ids));
  const existing =
    fresh || !gifts.length
      ? []
      : await tx
          .select({
            userId: recipes.userId,
            id: recipes.id,
            name: recipes.name,
            allergens: recipes.allergens,
          })
          .from(recipes)
          .where(and(inArray(recipes.userId, ids), eq(recipes.isActive, true)));
  const cats =
    fresh || !gifts.length
      ? []
      : await tx
          .select()
          .from(categories)
          .where(inArray(categories.userId, ids));
  const copies = fresh
    ? []
    : await tx
        .select()
        .from(starterCopies)
        .where(inArray(starterCopies.userId, ids));
  const base = new Map(kit.items.map((i) => [signature(i), i]));
  const rows: Summary[] = [];
  for (const { id: userId, username: name } of accounts) {
    const row: Summary = {
      name,
      items: 0,
      recipes: 0,
      skipped: 0,
      free: [],
      conflicts: [],
    };
    rows.push(row);
    const mine = stock.filter((i) => i.userId === userId);
    const names = new Map(mine.map((i) => [signature(i), i]));
    const groupsByName = new Map(
      groups
        .filter((c) => c.userId === userId)
        .map((c) => [norm(c.name), c.id]),
    );
    const receipts = new Map(
      copies
        .filter((c) => c.userId === userId)
        .map((c) => [c.source, c.localId]),
    );
    const newReceipts: (typeof starterCopies.$inferInsert)[] = [],
      newGroups: (typeof ingredientCategories.$inferInsert)[] = [],
      newStock: (typeof ingredients.$inferInsert)[] = [];
    const newRecipes: (typeof recipes.$inferInsert)[] = [],
      lines: (typeof recipeIngredients.$inferInsert)[] = [],
      links: (typeof recipeSubrecipes.$inferInsert)[] = [];
    const all = existing.filter((r) => r.userId === userId);
    const byRecipe = new Map(all.map((r) => [norm(r.name), r]));
    const resolved = new Map<
      string,
      { id: string; allergens: string[] | null }
    >();
    let categoryId = cats.find(
      (c) => c.userId === userId && norm(c.name) === "pastry pro",
    )?.id;
    const addItem = (input: BaseItem) => {
      const key = signature(input),
        i = base.get(key) ?? input;
      const tracked = mine.find(
        (x) => x.id === receipts.get("i:" + i.id) && x.unit === i.unit,
      );
      const found = names.get(key) ?? tracked;
      if (found) return found;
      const group = norm(i.category);
      let cid = groupsByName.get(group);
      if (!cid) {
        cid = uid();
        newGroups.push({ id: cid, userId, name: i.category });
        groupsByName.set(group, cid);
      }
      const id = uid();
      newStock.push({
        id,
        userId,
        name: i.name,
        unit: i.unit,
        costPerUnit: String(i.price),
        weightPerPieceG: i.weight ? String(i.weight) : null,
        categoryId: cid,
        allergens: i.allergens,
      });
      const value = {
        id,
        userId,
        name: i.name,
        unit: i.unit,
        allergens: i.allergens,
      };
      names.set(key, value);
      newReceipts.push({ userId, source: "i:" + i.id, localId: id });
      row.items++;
      return value;
    };
    if (includeBase)
      for (const i of kit.items) {
        const n = row.items;
        addItem(i);
        if (row.items === n) row.skipped++;
      }
    for (const gift of gifts) {
      if (
        byRecipe.has(norm(gift.name)) ||
        resolved.has(gift.id) ||
        all.some((r) => r.id === receipts.get("r:" + gift.id))
      ) {
        row.skipped++;
        row.conflicts.push(gift.name);
        continue;
      }
      for (const part of gift.parts) {
        if (resolved.has(part.id)) continue;
        const tracked = all.find((r) => r.id === receipts.get("r:" + part.id));
        if (tracked) {
          resolved.set(part.id, tracked);
          continue;
        }
        // Do not substitute a client's unrelated recipe for a component with the same name.
        let title = part.name,
          n = 1;
        while (byRecipe.has(norm(title)))
          title = `${part.name} (Pastry Pro ${n++})`;
        const id = uid();
        const allergens = new Set<string>();
        for (const line of part.lines) {
          const i = addItem(line.item);
          for (const a of i.allergens ?? []) allergens.add(a);
          lines.push({
            recipeId: id,
            ingredientId: i.id,
            quantity: line.quantity,
            unit: line.unit,
          });
        }
        for (const child of part.children) {
          const r = resolved.get(child.id)!;
          for (const a of r.allergens ?? []) allergens.add(a);
          links.push({
            parentRecipeId: id,
            childRecipeId: r.id,
            quantity: child.quantity,
            unit: child.unit,
          });
        }
        if (!categoryId) {
          categoryId = uid();
          if (apply)
            await tx
              .insert(categories)
              .values({ id: categoryId, userId, name: "Pastry Pro" });
        }
        const copy = {
          id,
          userId,
          name: title,
          categoryId,
          allergens: Array.from(allergens),
          description: part.description,
          instructions: part.instructions,
          servings: part.servings,
          totalYieldGrams: part.totalYieldGrams,
        };
        newRecipes.push(copy);
        byRecipe.set(norm(title), copy);
        resolved.set(part.id, copy);
        newReceipts.push({ userId, source: "r:" + part.id, localId: id });
        row.recipes++;
        row.free.push(title);
      }
    }
    if (!apply) continue;
    if (newGroups.length)
      await tx.insert(ingredientCategories).values(newGroups);
    for (let i = 0; i < newStock.length; i += 500)
      await tx.insert(ingredients).values(newStock.slice(i, i + 500));
    if (newRecipes.length) await tx.insert(recipes).values(newRecipes);
    for (let i = 0; i < lines.length; i += 1000)
      await tx.insert(recipeIngredients).values(lines.slice(i, i + 1000));
    if (links.length) await tx.insert(recipeSubrecipes).values(links);
    if (newReceipts.length)
      await tx
        .insert(starterCopies)
        .values(newReceipts)
        .onConflictDoUpdate({
          target: [starterCopies.userId, starterCopies.source],
          set: { localId: sql`excluded.local_id` },
        });
  }
  return rows;
}
export async function seedCatalog(tx: Tx, userId: string) {
  const { document } = await readKit(tx);
  await deliver(
    tx,
    [{ id: userId, username: "" }],
    document,
    true,
    document.gifts.filter((g) => g.auto),
    true,
    true,
  );
}
