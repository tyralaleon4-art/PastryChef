import { convertIngredientToGrams } from "./recipeMetrics";
import type { RecipeWithDetails, RecipeSubrecipe } from "./schema";

type NutritionRecipe = Pick<RecipeWithDetails, "id" | "recipeIngredients" | "totalYieldGrams"> & {
  recipeSubrecipes?: RecipeSubrecipe[];
};

export function recipeNutrition(id: string, recipes: Map<string, NutritionRecipe>) {
  const path = new Set<string>();
  function totals(recipeId: string) {
    const recipe = recipes.get(recipeId);
    if (!recipe) throw new Error("Missing subrecipe");
    path.add(recipeId);
    const sum = { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, weight: 0 };
    for (const line of recipe.recipeIngredients) {
      const ing = line.ingredient;
      const grams = convertIngredientToGrams(Number(line.quantity), line.unit, ing);
      sum.weight += grams;
      const factor = grams / 100;
      sum.calories += Number(ing.caloriesPer100g || 0) * factor;
      sum.protein += Number(ing.proteinPer100g || 0) * factor;
      sum.fat += Number(ing.fatPer100g || 0) * factor;
      sum.carbs += Number(ing.carbsPer100g || 0) * factor;
      sum.fiber += Number(ing.fiberPer100g || 0) * factor;
    }
    for (const sub of recipe.recipeSubrecipes ?? []) {
      const quantity = Number(sub.quantity);
      if (path.has(sub.childRecipeId) || !(quantity > 0)) continue;
      const child = totals(sub.childRecipeId);
      const grams = sub.unit === "portions" ? child.weight * quantity : convertIngredientToGrams(quantity, sub.unit);
      const factor = child.weight > 0 ? grams / child.weight : 0;
      sum.weight += grams;
      sum.calories += child.calories * factor;
      sum.protein += child.protein * factor;
      sum.fat += child.fat * factor;
      sum.carbs += child.carbs * factor;
      sum.fiber += child.fiber * factor;
    }
    path.delete(recipeId);
    if (!sum.weight) sum.weight = Number(recipe.totalYieldGrams || 0);
    return sum;
  }
  const result = totals(id);
  const round = (value: number) => Math.round(value * 10) / 10;
  const per100 = result.weight > 0 ? 100 / result.weight : 0;
  return {
    totalCalories: Math.round(result.calories), totalProtein: round(result.protein),
    totalFat: round(result.fat), totalCarbs: round(result.carbs), totalFiber: round(result.fiber),
    totalWeightG: Math.round(result.weight),
    per100g: per100 ? {
      calories: Math.round(result.calories * per100), protein: round(result.protein * per100),
      fat: round(result.fat * per100), carbs: round(result.carbs * per100), fiber: round(result.fiber * per100),
    } : null,
  };
}
