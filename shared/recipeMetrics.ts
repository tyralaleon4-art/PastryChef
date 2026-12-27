import type { Ingredient, RecipeWithDetails, RecipeSubrecipeWithChild } from "./schema";

// Ingredients with unit "szt" are priced per piece; everything else per kg (1 l = 1 kg).
export const isPiece = (ingredient?: { unit?: string | null } | null) => ingredient?.unit === "szt";

export const priceUnit = (ingredient?: { unit?: string | null } | null, pl = true) =>
  isPiece(ingredient) ? (pl ? "PLN/szt." : "PLN/pc") : "PLN/kg";

export function ingredientCost(quantity: number, unit: string, ingredient?: Partial<Ingredient> | null): number {
  const price = Number(ingredient?.costPerUnit || 0);
  if (!isPiece(ingredient)) return price * convertIngredientToKg(quantity, unit, ingredient);
  if (["pcs", "szt"].includes(unit.toLowerCase())) return price * Math.max(0, Number(quantity) || 0);
  const each = Number(ingredient?.weightPerPieceG || 0);
  return each > 0 ? (price * convertIngredientToGrams(quantity, unit, ingredient)) / each : 0;
}

export function convertIngredientToGrams(
  quantity: number,
  unit: string,
  ingredient?: Partial<Ingredient> | null,
): number {
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  switch (unit.toLowerCase()) {
    case "g":
      return qty;
    case "kg":
      return qty * 1000;
    case "ml":
      return qty;
    case "l":
      return qty * 1000;
    case "pcs":
    case "szt":
      // Packaging has no weight, so it never inflates the batch mass.
      return qty * Number(ingredient?.weightPerPieceG || (isPiece(ingredient) ? 0 : 100));
    default:
      return qty;
  }
}

export function convertIngredientToKg(
  quantity: number,
  unit: string,
  ingredient?: Partial<Ingredient> | null,
): number {
  return convertIngredientToGrams(quantity, unit, ingredient) / 1000;
}

export interface RecipeMetrics {
  totalCost: number;
  totalWeightGrams: number;
  totalWeightKg: number;
  costPerKg: number;
  allergens: string[];
  isVegan: boolean;
  isGlutenFree: boolean;
  isLactoseFree: boolean;
}

export function getRecipeBaseWeightGrams(
  recipe: Pick<RecipeWithDetails, "recipeIngredients" | "totalYieldGrams" | "recipeSubrecipes">,
  recipeMap?: Map<string, RecipeWithDetails>,
  visited: Set<string> = new Set(),
): number {
  let weightG = 0;
  for (const ri of recipe.recipeIngredients || []) {
    weightG += convertIngredientToGrams(Number(ri.quantity), ri.unit, ri.ingredient);
  }
  for (const sub of recipe.recipeSubrecipes || []) {
    const qty = Number(sub.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const unit = (sub.unit || "g").toLowerCase();
    if (unit === "g") {
      weightG += qty;
    } else if (unit === "kg") {
      weightG += qty * 1000;
    } else {
      const child = recipeMap?.get(sub.childRecipeId) ?? (sub.childRecipe as RecipeWithDetails | undefined);
      if (child && !visited.has(sub.childRecipeId)) {
        const nextVisited = new Set(visited);
        nextVisited.add(sub.childRecipeId);
        const childWeight = getRecipeBaseWeightGrams(child, recipeMap, nextVisited);
        weightG += childWeight * qty;
      }
    }
  }
  if (weightG <= 0 && recipe.totalYieldGrams) {
    const yieldG = Number(recipe.totalYieldGrams);
    if (Number.isFinite(yieldG) && yieldG > 0) return yieldG;
  }
  return weightG;
}

export function calculateRecipeMetrics(
  recipe: RecipeWithDetails,
  recipeMap?: Map<string, RecipeWithDetails>,
  visited: Set<string> = new Set(),
): RecipeMetrics {
  const nextVisited = new Set(visited);
  if (recipe.id) nextVisited.add(recipe.id);

  let totalCost = 0;
  let totalWeightGrams = 0;
  const allergenSet = new Set<string>(Array.isArray(recipe.allergens) ? recipe.allergens : []);
  let isVegan = true;
  let isGlutenFree = true;
  let isLactoseFree = true;
  let hasItems = false;

  for (const ri of recipe.recipeIngredients || []) {
    hasItems = true;
    const weightKg = convertIngredientToKg(Number(ri.quantity), ri.unit, ri.ingredient);
    totalWeightGrams += weightKg * 1000;
    totalCost += ingredientCost(Number(ri.quantity), ri.unit, ri.ingredient);
    if (Array.isArray(ri.ingredient?.allergens)) {
      ri.ingredient.allergens.forEach((a) => allergenSet.add(a));
    }
    if (ri.ingredient && !ri.ingredient.isVegan) isVegan = false;
    if (ri.ingredient && !ri.ingredient.isGlutenFree) isGlutenFree = false;
    if (ri.ingredient && !ri.ingredient.isLactoseFree) isLactoseFree = false;
  }

  for (const sub of recipe.recipeSubrecipes || []) {
    const qty = Number(sub.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    if (nextVisited.has(sub.childRecipeId)) continue;

    const child = recipeMap?.get(sub.childRecipeId) ?? (sub.childRecipe as RecipeWithDetails | undefined);
    if (!child) continue;

    hasItems = true;
    const childMetrics = calculateRecipeMetrics(child, recipeMap, nextVisited);
    const unit = (sub.unit || "g").toLowerCase();

    let fraction = 0;
    let addedWeightG = 0;
    if (unit === "g") {
      addedWeightG = qty;
      fraction = childMetrics.totalWeightGrams > 0 ? qty / childMetrics.totalWeightGrams : 0;
    } else if (unit === "kg") {
      addedWeightG = qty * 1000;
      fraction = childMetrics.totalWeightGrams > 0 ? (qty * 1000) / childMetrics.totalWeightGrams : 0;
    } else {
      // "portions" / "porcje" / "pcs" -> fraction of full child recipe batch
      fraction = qty;
      addedWeightG = childMetrics.totalWeightGrams * qty;
    }

    totalWeightGrams += addedWeightG;
    totalCost += childMetrics.totalCost * fraction;
    childMetrics.allergens.forEach((a) => allergenSet.add(a));
    if (!childMetrics.isVegan) isVegan = false;
    if (!childMetrics.isGlutenFree) isGlutenFree = false;
    if (!childMetrics.isLactoseFree) isLactoseFree = false;
  }

  if (totalWeightGrams <= 0 && recipe.totalYieldGrams) {
    const yieldG = Number(recipe.totalYieldGrams);
    if (Number.isFinite(yieldG) && yieldG > 0) totalWeightGrams = yieldG;
  }

  const totalWeightKg = totalWeightGrams / 1000;
  return {
    totalCost,
    totalWeightGrams,
    totalWeightKg,
    costPerKg: totalWeightKg > 0 ? totalCost / totalWeightKg : 0,
    allergens: Array.from(allergenSet),
    isVegan: hasItems ? isVegan : Boolean(recipe.isVegan),
    isGlutenFree: hasItems ? isGlutenFree : Boolean(recipe.isGlutenFree),
    isLactoseFree: hasItems ? isLactoseFree : Boolean(recipe.isLactoseFree),
  };
}

export interface ExpandedIngredientLine {
  ingredientId: string;
  ingredientName: string;
  quantity: number;
  unit: string;
  sourceRecipeName: string;
}

export function expandRecipeToBaseIngredients(
  recipe: RecipeWithDetails,
  scaleFactor: number,
  recipeMap?: Map<string, RecipeWithDetails>,
  sourceLabel?: string,
  visited: Set<string> = new Set(),
): ExpandedIngredientLine[] {
  if (!Number.isFinite(scaleFactor) || scaleFactor <= 0) return [];
  const nextVisited = new Set(visited);
  if (recipe.id) nextVisited.add(recipe.id);

  const label = sourceLabel || recipe.name;
  const lines: ExpandedIngredientLine[] = [];

  for (const ri of recipe.recipeIngredients || []) {
    lines.push({
      ingredientId: ri.ingredientId,
      ingredientName: ri.ingredient.name,
      quantity: Number(ri.quantity) * scaleFactor,
      unit: ri.unit,
      sourceRecipeName: label,
    });
  }

  for (const sub of recipe.recipeSubrecipes || []) {
    const qty = Number(sub.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    if (nextVisited.has(sub.childRecipeId)) continue;

    const child = recipeMap?.get(sub.childRecipeId) ?? (sub.childRecipe as RecipeWithDetails | undefined);
    if (!child) continue;

    const childBaseWeightG = getRecipeBaseWeightGrams(child, recipeMap, nextVisited);
    const unit = (sub.unit || "g").toLowerCase();
    let childScale = 0;
    if (unit === "g") {
      childScale = childBaseWeightG > 0 ? (qty * scaleFactor) / childBaseWeightG : 0;
    } else if (unit === "kg") {
      childScale = childBaseWeightG > 0 ? (qty * 1000 * scaleFactor) / childBaseWeightG : 0;
    } else {
      childScale = qty * scaleFactor;
    }

    if (childScale > 0) {
      lines.push(
        ...expandRecipeToBaseIngredients(
          child,
          childScale,
          recipeMap,
          `${label} → ${child.name}`,
          nextVisited,
        ),
      );
    }
  }

  return lines;
}

export function calculatePanScaleFactor(baseDiameterCm: number, targetDiameterCm: number): number {
  if (!Number.isFinite(baseDiameterCm) || !Number.isFinite(targetDiameterCm)) return 0;
  if (baseDiameterCm <= 0 || targetDiameterCm <= 0) return 0;
  const ratio = targetDiameterCm / baseDiameterCm;
  return ratio * ratio;
}

export interface PricingCalculation {
  totalProductionCost: number;
  costPerPortion: number;
  suggestedNetTotal: number;
  suggestedNetPerPortion: number;
  suggestedGrossTotal: number;
  suggestedGrossPerPortion: number;
  profitTotal: number;
  profitPerPortion: number;
}

export function calculatePricing(params: {
  totalCost: number;
  packagingCost?: number;
  overheadCost?: number;
  portions: number;
  hourlyRate?:number;
  minutes?:number;
  marginPercent?:number|null;
  targetFoodCostPercent: number;
  vatRatePercent: number;
}): PricingCalculation {
  const cost = (amount = 0) => Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const totalProductionCost = cost(params.totalCost) + cost(params.packagingCost) + cost(params.overheadCost) + cost(params.hourlyRate)*cost(params.minutes)/60;
  const portions = Number.isFinite(params.portions) && params.portions > 0 ? params.portions : 1;
  const foodCostPct = Number(params.targetFoodCostPercent);
  const vatRate = Math.max(0, Number(params.vatRatePercent) || 0);

  const costPerPortion = totalProductionCost / portions;
  const margin=params.marginPercent;
  const suggestedNetTotal = margin!=null&&margin>=0&&margin<100 ? totalProductionCost/(1-margin/100) : foodCostPct > 0 ? totalProductionCost / (foodCostPct / 100) : 0;
  const suggestedNetPerPortion = suggestedNetTotal / portions;
  const vatMultiplier = 1 + vatRate / 100;
  const suggestedGrossTotal = suggestedNetTotal * vatMultiplier;
  const suggestedGrossPerPortion = suggestedNetPerPortion * vatMultiplier;
  const profitTotal = suggestedNetTotal - totalProductionCost;
  const profitPerPortion = suggestedNetPerPortion - costPerPortion;

  return {
    totalProductionCost,
    costPerPortion,
    suggestedNetTotal,
    suggestedNetPerPortion,
    suggestedGrossTotal,
    suggestedGrossPerPortion,
    profitTotal,
    profitPerPortion,
  };
}

/**
 * Checks whether adding edges (parentId -> childId) introduces a cycle
 * into the directed subrecipe graph (including direct self-loops).
 */
export function hasRecipeCycle(
  parentId: string,
  candidateChildIds: string[],
  existingEdges: Array<{ parentRecipeId: string; childRecipeId: string }>,
): boolean {
  const adjacency = new Map<string, string[]>();
  for (const edge of existingEdges) {
    // Replace existing edges of parentId with candidateChildIds
    if (edge.parentRecipeId === parentId) continue;
    const list = adjacency.get(edge.parentRecipeId) ?? [];
    list.push(edge.childRecipeId);
    adjacency.set(edge.parentRecipeId, list);
  }

  for (const childId of candidateChildIds) {
    if (childId === parentId) return true;
    // DFS from childId to see if parentId is reachable
    const stack = [childId];
    const seen = new Set<string>();
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (current === parentId) return true;
      if (seen.has(current)) continue;
      seen.add(current);
      const next = adjacency.get(current);
      if (next) {
        for (const n of next) stack.push(n);
      }
    }
  }
  return false;
}
