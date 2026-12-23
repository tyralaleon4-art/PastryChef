import type { RecipeWithDetails, IngredientWithStock, ProductionPlanWithDetails } from "@shared/schema";
import { calculateRecipeMetrics } from "@shared/recipeMetrics";

// One entry per raw ingredient, even when it occurs in several sub-recipes.
export function recipeIngredients(recipe: RecipeWithDetails, recipes: Map<string, RecipeWithDetails>) {
  const names = new Map<string, string>();
  const visited = new Set<string>();
  function visit(r: RecipeWithDetails) {
    if (visited.has(r.id)) return;
    visited.add(r.id);
    for (const line of r.recipeIngredients ?? []) names.set(line.ingredientId, line.ingredient.name.toLowerCase());
    for (const sub of r.recipeSubrecipes ?? []) {
      const child = recipes.get(sub.childRecipeId) ?? sub.childRecipe;
      if (child) visit(child as RecipeWithDetails);
    }
  }
  visit(recipe);
  return names;
}

export function matchesRecipe(recipe: RecipeWithDetails, names: Map<string, string>, search: string, ids: string[]) {
  const text = search.trim().toLowerCase();
  return ids.every(id => names.has(id)) && (!text || recipe.name.toLowerCase().includes(text) ||
    !!recipe.description?.toLowerCase().includes(text) || Array.from(names.values()).some(name => name.includes(text)));
}

export function analyzeRecipes(recipes: RecipeWithDetails[], ingredients: IngredientWithStock[], plans: ProductionPlanWithDetails[]) {
  const byId = new Map(recipes.map(r => [r.id, r]));
  const usage = new Map<string, number>();
  const ranking = recipes.map(recipe => {
    recipeIngredients(recipe, byId).forEach((_, id) => usage.set(id, (usage.get(id) ?? 0) + 1));
    const { totalCost, totalWeightKg, costPerKg } = calculateRecipeMetrics(recipe, byId);
    return { id: recipe.id, name: recipe.name, category: recipe.category?.name, totalCost, totalWeightKg, costPerKg };
  }).sort((a, b) => b.costPerKg - a.costPerKg);
  const rates = new Map(ranking.map(r => [r.id, r.costPerKg]));
  const used = ingredients.filter(i => usage.has(i.id)).map(ingredient => ({
    ingredient, count: usage.get(ingredient.id)!, missingPrice: !(Number(ingredient.costPerUnit) > 0), missingSupplier: !ingredient.supplier?.trim(),
  })).sort((a, b) => b.count - a.count || a.ingredient.name.localeCompare(b.ingredient.name));
  const frequency = new Map<string, { name: string; count: number }>();
  const production = plans.map(plan => {
    let cost = 0;
    for (const line of plan.productionPlanRecipes) {
      const recipe = byId.get(line.recipeId) ?? line.recipe;
      const rate = rates.get(line.recipeId) ?? calculateRecipeMetrics(recipe, byId).costPerKg;
      cost += rate * Number(line.targetWeight) / (line.targetUnit === "kg" || line.targetUnit === "l" ? 1 : 1000);
      const entry = frequency.get(recipe.id) ?? { name: recipe.name, count: 0 };
      entry.count++;
      frequency.set(recipe.id, entry);
    }
    return { ...plan, cost };
  });
  const active = production.filter(p => !p.archived && p.status === "active");
  return {
    ranking, used, missing: used.filter(i => i.missingPrice || i.missingSupplier),
    average: ranking.length ? ranking.reduce((sum, r) => sum + r.costPerKg, 0) / ranking.length : 0,
    activeCost: active.reduce((sum, p) => sum + p.cost, 0),
    active, archived: production.filter(p => p.archived), other: production.filter(p => !p.archived && p.status !== "active"),
    frequent: Array.from(frequency.values()).sort((a, b) => b.count - a.count),
  };
}
