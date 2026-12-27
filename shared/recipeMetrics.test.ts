import { recipeNutrition } from "./recipeNutrition";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculatePanScaleFactor,
  calculatePricing,
  calculateRecipeMetrics,
  expandRecipeToBaseIngredients,
  hasRecipeCycle,
  ingredientCost,
  convertIngredientToGrams,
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
  servings: null,
  deletedAt: null,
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

test("nutrition scales nested batches, counts repeated uses and ignores back edges", () => {
  const ingredient = makeIngredient({ caloriesPer100g: "200", proteinPer100g: "4", fatPer100g: "10", carbsPer100g: "21", fiberPer100g: "2" });
  const cream = makeRecipe({ id: "cream", recipeIngredients: [{ id: "line", recipeId: "cream", ingredientId: ingredient.id, quantity: "500", unit: "g", ingredient, notes: null }] });
  const filling = makeRecipe({ id: "filling" });
  const cake = makeRecipe({ id: "cake" });
  const link = (parent: RecipeWithDetails, child: RecipeWithDetails, quantity: string, unit: string) =>
    parent.recipeSubrecipes!.push({ id: `${parent.id}-${child.id}`, parentRecipeId: parent.id, childRecipeId: child.id, quantity, unit, childRecipe: child });
  link(filling, cream, "0.25", "kg");
  link(cake, filling, "2", "portions");
  link(cake, cream, "50", "g");
  link(cream, cake, "100", "g");
  assert.deepEqual(recipeNutrition(cake.id, new Map([cream, filling, cake].map(r => [r.id, r]))), {
    totalWeightG: 550, totalCalories: 1100, totalProtein: 22, totalFat: 55, totalCarbs: 115.5, totalFiber: 11,
    per100g: { calories: 200, protein: 4, fat: 10, carbs: 21, fiber: 2 },
  });
});

test("packaging and overhead are added once before pricing, VAT and portioning", () => {
  const result = calculatePricing({ totalCost: 50, packagingCost: 7.25, overheadCost: 12.75,
    portions: 10, targetFoodCostPercent: 25, vatRatePercent: 8 });
  assert.equal(result.totalProductionCost, 70);
  assert.equal(result.costPerPortion, 7);
  assert.equal(result.suggestedNetTotal, 280);
  assert.equal(result.suggestedNetPerPortion, 28);
  assert.equal(result.suggestedGrossTotal.toFixed(2), "302.40");
  assert.equal(result.suggestedGrossPerPortion.toFixed(2), "30.24");
  assert.equal(result.profitTotal, 210);
  assert.equal(result.profitPerPortion, 21);
});

test("zero extras preserve original pricing; extras work without ingredient costs", () => {
  const params = { totalCost: 10, portions: 1, targetFoodCostPercent: 50, vatRatePercent: 0 };
  assert.deepEqual(calculatePricing(params), calculatePricing({ ...params, packagingCost: 0, overheadCost: 0 }));
  const result = calculatePricing({ ...params, totalCost: 0, overheadCost: 15 });
  assert.equal(result.totalProductionCost, 15);
  assert.equal(result.suggestedGrossTotal, 30);
  assert.equal(result.profitPerPortion, 15);
});

import { portionScale, portionQuantity } from './portions';
import { recipeDraft } from './recipe-draft';
import { insertRecipeSchema } from './schema';

test('portion scaling uses an explicit base, positive integers and preserves old drafts',()=>{
 for(const invalid of ['', '0', '-1', '1.5','12abc','1e2','1000001']){
  assert.equal(portionScale(invalid,'35'),null);
  assert.equal(portionScale('12',invalid),null);
 }
 for(const servings of [0,-2,2.5,1000001])assert.equal(insertRecipeSchema.safeParse({name:'Cake',servings}).success,false);
 assert.equal(insertRecipeSchema.parse({name:'Cake',servings:12}).servings,12);
 assert.equal(insertRecipeSchema.partial().parse({servings:null}).servings,null);
 const old={name:'Cake',description:'',categoryId:'',totalYieldGrams:'',instructions:[],isVegan:false,isGlutenFree:false,isLactoseFree:false,recipeIngredients:[],recipeSubrecipes:[]};
 assert.equal(recipeDraft.parse(old).servings,undefined);
 assert.equal(recipeDraft.parse({...old,servings:'12'}).servings,'12');
});

test('12 to 35 scales pieces, subrecipes and costs before rounding, without a declared weight or mutation',()=>{
 const scale=portionScale('12','35')!;
 const sugar=makeIngredient({costPerUnit:'20'});
 const eggs=makeIngredient({id:'egg',weightPerPieceG:'50',costPerUnit:'10'});
 const child=makeRecipe({id:'child',recipeIngredients:[{id:'1',recipeId:'child',ingredientId:sugar.id,ingredient:sugar,quantity:'600',unit:'g',notes:null}]});
 const cake=makeRecipe({id:'parent',servings:12,recipeIngredients:[{id:'2',recipeId:'parent',ingredientId:eggs.id,ingredient:eggs,quantity:'1',unit:'pcs',notes:null}],recipeSubrecipes:[{id:'sub',parentRecipeId:'parent',childRecipeId:'child',childRecipe:child,quantity:'600',unit:'g'}]});
 const original=JSON.stringify(cake);
 const lines=expandRecipeToBaseIngredients(cake,scale.factor);
 assert.equal(lines[0].quantity,35/12);
 assert.equal(portionQuantity(lines[0].quantity),'2.917');
 assert.equal(portionQuantity(lines[1].quantity),'1750');
 const totalCost=calculateRecipeMetrics(cake).totalCost*scale.factor;
 assert.equal(totalCost.toFixed(2),'36.46');
 const price=calculatePricing({totalCost,portions:scale.to,targetFoodCostPercent:25,vatRatePercent:8});
 assert.equal(price.costPerPortion.toFixed(2),'1.04');
 assert.equal(JSON.stringify(cake),original);
 assert.equal(portionScale('35','12')!.factor,12/35);
 assert.equal(calculatePanScaleFactor(18,24),(24/18)**2);
});

import { batchPortions } from './portions';
test('pricing agrees with PDF for weight, pan, fractional and manual yields', () => {
  for (const [factor,label] of [[2,'24'], [calculatePanScaleFactor(18,24),'21.333'], [1/24,'0.5']] as const) {
    const portions = batchPortions(12, factor)!;
    assert.equal(portionQuantity(portions),label);
    const totalCost = 12 * factor;
    const price = calculatePricing({totalCost, portions, targetFoodCostPercent:25, vatRatePercent:8});
    assert.equal(price.costPerPortion, totalCost / portions);
    assert.equal(price.costPerPortion,1);
    assert.equal(price.suggestedNetPerPortion,4);
  }
  assert.equal(batchPortions(12,2,'18'),18);
  assert.equal(batchPortions(12,2,''),24);
  assert.equal(batchPortions(null,2),undefined);
});

test("pieces are priced per piece, packaging has no mass, 1 l weighs 1 kg", () => {
  const box = { unit: "szt", costPerUnit: "3.50", weightPerPieceG: null };
  const egg = { unit: "szt", costPerUnit: "1.00", weightPerPieceG: "55" };
  const cream = { unit: "kg", costPerUnit: "20", densityGPerMl: "0.9" };
  assert.equal(ingredientCost(2, "pcs", box), 7);
  assert.equal(convertIngredientToGrams(2, "pcs", box), 0);
  assert.equal(ingredientCost(3, "pcs", egg), 3);
  assert.equal(ingredientCost(110, "g", egg), 2);
  assert.equal(convertIngredientToGrams(3, "pcs", egg), 165);
  assert.equal(convertIngredientToGrams(1, "l", cream), 1000);
  assert.equal(ingredientCost(500, "ml", cream), 10);
});
