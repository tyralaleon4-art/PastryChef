import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeRecipes, matchesRecipe, recipeIngredients } from "./recipe-analysis";
import type { IngredientWithStock, RecipeWithDetails, ProductionPlanWithDetails } from "@shared/schema";

const cream = { id: "a", name: "Śmietanka 36%", costPerUnit: "20", supplier: " " } as IngredientWithStock;
const berries = { id: "b", name: "Maliny", costPerUnit: "0", supplier: "Sad" } as IngredientWithStock;
function recipe(id: string, ingredients: IngredientWithStock[], child?: RecipeWithDetails) {
  return {
    id, name: id, description: "Letni deser",
    recipeIngredients: ingredients.map(ingredient => ({ ingredient, ingredientId: ingredient.id, quantity: "500", unit: "g" })),
    recipeSubrecipes: child ? [{ childRecipeId: child.id, childRecipe: child, quantity: "500", unit: "g" }] : [],
  } as RecipeWithDetails;
}
const base = recipe("Krem", [cream]);
const filling = recipe("Mus", [berries], base);
const cake = recipe("Tort", [berries], filling);
const recipes = [cake, filling, base];

test("search includes descriptions and nested ingredients; all selections must match", () => {
  const map = new Map(recipes.map(r => [r.id, r]));
  const names = recipeIngredients(cake, map);
  for (const search of ["tort", "letni", " ŚMIETANKA ", "Maliny"]) {
    assert.ok(matchesRecipe(cake, names, search, ["a", "b"]));
  }
  assert.equal(matchesRecipe(base, recipeIngredients(base, map), "", ["a", "b"]), false);
  assert.equal(matchesRecipe(cake, names, "cukier", []), false);
});

test("costs scale to grams and kg; archive excluded from active KPI, included in frequency", () => {
  const plan = (archived: boolean, targetWeight: string, targetUnit: string) => ({
    archived, status: "active", productionPlanRecipes: [{ recipeId: cake.id, recipe: cake, targetWeight, targetUnit }],
  } as ProductionPlanWithDetails);
  const report = analyzeRecipes(recipes, [berries, cream, { ...cream, id: "unused" }], [plan(false,"500","g"), plan(false,"2","kg"), plan(true,"1","kg")]);
  assert.equal(report.activeCost, 12.5);
  assert.equal(report.archived[0].cost, 5);
  assert.equal(report.frequent[0].count, 3);
  assert.equal(report.average, 35 / 3);
  assert.deepEqual(report.ranking.map(r => [r.name,r.totalCost,r.costPerKg,r.price]), [["Krem",10,20,80],["Mus",10,10,40],["Tort",5,5,20]]);
  assert.deepEqual(report.missing.map(r => [r.ingredient.name,r.count,r.missingSupplier,r.missingPrice]), [["Śmietanka 36%",3,true,false],["Maliny",2,false,true]]);
});
