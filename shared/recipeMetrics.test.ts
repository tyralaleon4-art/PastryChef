import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculatePanScaleFactor,
  calculatePricing,
  calculateRecipeMetrics,
  expandRecipeToBaseIngredients,
  hasRecipeCycle,
} from "./recipeMetrics";
import type { Ingredient, RecipeWithDetails } from "./schema";

const makeIngredient = (overrides: Partial<Ingredient>): Ingredient => ({
  id: "ing-1",
  userId: "u1",
  name: "Mąka",
  categoryId: null,
  unit: "kg",
  costPerUnit: "10.0000",
  supplier: null,
  currentStock: "0",
  minimumStock: "0",
  allergens: [],
  isVegan: true,
  isGlutenFree: true,
  isLactoseFree: true,
  densityGPerMl: null,
  weightPerPieceG: null,
  caloriesPer100g: null,
  proteinPer100g: null,
  fatPer100g: null,
  carbsPer100g: null,
  fiberPer100g: null,
  expiryDate: null,
  createdAt: null,
  ...overrides,
});

const makeRecipe = (overrides: Partial<RecipeWithDetails>): RecipeWithDetails => ({
  id: "rec-1",
  userId: "u1",
  name: "Biszkopt",
  description: null,
  categoryId: null,
  instructions: [],
  imageUrl: null,
  allergens: [],
  isVegan: true,
  isGlutenFree: true,
  isLactoseFree: true,
  isActive: true,
  totalYieldGrams: null,
  createdAt: null,
  updatedAt: null,
  category: null,
  recipeIngredients: [],
  recipeSubrecipes: [],
  ...overrides,
});

test("subrecipe cost, weight, allergens and expansion into base ingredients", () => {
  const flour = makeIngredient({
    id: "ing-flour",
    name: "Mąka pszenna",
    costPerUnit: "6.0000",
    allergens: ["Gluten"],
    isGlutenFree: false,
  });
  const cream = makeIngredient({
    id: "ing-cream",
    name: "Śmietanka 36%",
    costPerUnit: "20.0000",
    allergens: ["Milk"],
    isVegan: false,
    isLactoseFree: false,
  });

  // Base sponge: 500g flour -> 3.00 PLN, 500g total
  const sponge = makeRecipe({
    id: "rec-sponge",
    name: "Biszkopt",
    recipeIngredients: [
      { id: "ri-1", recipeId: "rec-sponge", ingredientId: flour.id, quantity: "500", unit: "g", notes: null, ingredient: flour },
    ],
  });

  // Cake: 250g sponge (half -> 1.50 PLN) + 500g cream (10.00 PLN) = 11.50 PLN, 750g total
  const cake = makeRecipe({
    id: "rec-cake",
    name: "Tort śmietankowy",
    recipeIngredients: [
      { id: "ri-2", recipeId: "rec-cake", ingredientId: cream.id, quantity: "500", unit: "g", notes: null, ingredient: cream },
    ],
    recipeSubrecipes: [
      {
        id: "sr-1",
        parentRecipeId: "rec-cake",
        childRecipeId: "rec-sponge",
        quantity: "250",
        unit: "g",
        childRecipe: sponge,
      },
    ],
  });

  const recipeMap = new Map<string, RecipeWithDetails>([
    [sponge.id, sponge],
    [cake.id, cake],
  ]);

  const metrics = calculateRecipeMetrics(cake, recipeMap);
  assert.equal(metrics.totalWeightGrams, 750);
  assert.ok(Math.abs(metrics.totalCost - 11.5) < 0.001);
  assert.deepEqual(metrics.allergens.sort(), ["Gluten", "Milk"]);
  assert.equal(metrics.isVegan, false);
  assert.equal(metrics.isGlutenFree, false);
  assert.equal(metrics.isLactoseFree, false);

  // Expanding cake at 2x scale should yield 1000g cream + 500g flour
  const expanded = expandRecipeToBaseIngredients(cake, 2, recipeMap);
  const byId = new Map(expanded.map((l) => [l.ingredientId, l.quantity]));
  assert.equal(byId.get("ing-cream"), 1000);
  assert.equal(byId.get("ing-flour"), 500);
});

test("cycle detection blocks self-loops and indirect cycles, allows valid DAGs", () => {
  assert.equal(hasRecipeCycle("A", ["A"], []), true);
  assert.equal(
    hasRecipeCycle("B", ["A"], [{ parentRecipeId: "A", childRecipeId: "B" }]),
    true,
  );
  assert.equal(
    hasRecipeCycle("C", ["A"], [
      { parentRecipeId: "A", childRecipeId: "B" },
      { parentRecipeId: "B", childRecipeId: "C" },
    ]),
    true,
  );
  // Diamond DAG: A -> B, A -> C, B -> C (no cycle)
  assert.equal(
    hasRecipeCycle("A", ["B", "C"], [{ parentRecipeId: "B", childRecipeId: "C" }]),
    false,
  );
});

test("pan/ring diameter scaling uses (d2 / d1)^2", () => {
  assert.ok(Math.abs(calculatePanScaleFactor(18, 24) - (24 / 18) ** 2) < 0.0001);
  assert.equal(calculatePanScaleFactor(20, 20), 1);
  assert.equal(calculatePanScaleFactor(20, 10), 0.25);
  assert.equal(calculatePanScaleFactor(0, 24), 0);
});

test("Food Cost % and VAT pricing calculation", () => {
  const result = calculatePricing({
    totalCost: 50,
    portions: 10,
    targetFoodCostPercent: 25,
    vatRatePercent: 8,
  });
  assert.equal(result.costPerPortion, 5);
  assert.equal(result.suggestedNetTotal, 200);
  assert.equal(result.suggestedNetPerPortion, 20);
  assert.ok(Math.abs(result.suggestedGrossTotal - 216) < 0.001);
  assert.ok(Math.abs(result.suggestedGrossPerPortion - 21.6) < 0.001);
  assert.equal(result.profitTotal, 150);
  assert.equal(result.profitPerPortion, 15);
});
