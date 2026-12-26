import { ingredients } from "@shared/schema";
import { eq, and, isNull } from "drizzle-orm";
import { registerInvoices } from "./invoice";
import { registerPhotoRecipes } from "./photo-recipe";
import {
  expandRecipeToBaseIngredients,
  getRecipeBaseWeightGrams,
} from "@shared/recipeMetrics";
import type { Express, Request, Response } from "express";
import { storage } from "./storage";
import { requireAuth } from "./auth";
import { aiRateLimiter } from "./rate-limit";
import type {
  ProductionPlanWithDetails,
} from "@shared/schema";

import { chatHandler } from "./ai-chat";
import { openai, compatible } from "./ai-provider";
import { registerUsage, runAI, aiError, AiError } from "./ai-usage";

export function registerAIRoutes(app: Express): void {
  registerUsage(app);
  registerPhotoRecipes(app, openai);
  registerInvoices(app, openai);
  // AI ingredient info - auto-fill with price, allergens, etc.
  app.post(
    "/api/ai/ingredient-info",
    requireAuth,
    aiRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const { name } = req.body;

        if (typeof name !== "string" || !name.trim() || name.length > 250) {
          return res.status(400).json({ error: "Ingredient name is required" });
        }

        const info = await runAI(
          req.session.userId!,
          "ingredient",
          `info:${name.trim().toLowerCase()}`,
          async (track) => {
            const response = await openai.chat.completions.create({
              model: "gpt-6-luna",
              store: false,
              messages: [
                {
                  role: "system",
                  content: `Jesteś ekspertem od składników cukierniczych i spożywczych w Polsce.
Zwracasz informacje o składnikach w formacie JSON. Podaj realistyczne ceny hurtowe w PLN za kilogram.
Alergeny podawaj z listy: Gluten, Crustaceans, Eggs, Fish, Peanuts, Soybeans, Milk, Nuts, Celery, Mustard, Sesame, Sulfites, Lupin, Mollusks.
Odpowiadaj TYLKO w formacie JSON bez dodatkowego tekstu.`,
                },
                {
                  role: "user",
                  content: `Podaj informacje o składniku: "${name}"

Zwróć JSON:
{
  "name": "pełna nazwa składnika po polsku",
  "pricePerKg": liczba (cena w PLN za kg),
  "allergens": ["lista alergenów"],
  "isVegan": boolean,
  "isGlutenFree": boolean,
  "isLactoseFree": boolean,
  "densityGPerMl": liczba lub null (gęstość g/ml dla płynów),
  "suggestedCategory": "sugerowana kategoria",
  "supplier": "przykładowy dostawca w Polsce",
  "caloriesPer100g": liczba (kcal na 100g),
  "proteinPer100g": liczba (g białka na 100g),
  "fatPer100g": liczba (g tłuszczu na 100g),
  "carbsPer100g": liczba (g węglowodanów na 100g),
  "fiberPer100g": liczba (g błonnika na 100g)
}`,
                },
              ],
              response_format: { type: "json_object" },
              max_completion_tokens: 800,
            });

            track(response);
            const content = response.choices[0]?.message?.content || "{}";
            const ingredientInfo = JSON.parse(content);

            if (
              !ingredientInfo?.name ||
              typeof ingredientInfo.pricePerKg !== "number" ||
              response.choices[0].finish_reason === "length"
            )
              throw new AiError(422, "AI_INVALID");
            return ingredientInfo;
          },
        );
        res.json(info);
      } catch (error) {
        if (aiError(res, error)) return;
        res.status(500).json({ error: "Failed to get ingredient info" });
      }
    },
  );

  // AI bulk fill nutrition for all ingredients missing values
  app.post(
    "/api/ai/fill-nutrition",
    requireAuth,
    aiRateLimiter,
    async (req: Request, res: Response) => {
      try {
        const userId = req.session.userId!;
        const allIngredients = await storage.getIngredients(userId);
        const missing = allIngredients.filter(
          (i) =>
            !i.caloriesPer100g &&
            !i.proteinPer100g &&
            !i.fatPer100g &&
            !i.carbsPer100g,
        );

        if (missing.length === 0) {
          return res.json({
            updated: 0,
            total: 0,
            message: "Wszystkie składniki mają już wartości odżywcze",
          });
        }

        let updated = 0,
          limited = false;
        const errors: string[] = [];

        // Process in batches of 5 to avoid rate limits
        const BATCH = 5;
        for (let i = 0; i < missing.length; i += BATCH) {
          const batch = missing.slice(i, i + BATCH);
          await Promise.all(
            batch.map(async (ingredient) => {
              try {
                await runAI(
                  userId,
                  "ingredient",
                  "nutrition:" + ingredient.id,
                  async (track) => {
                    const response = await compatible(
                      "gpt-4o-mini",
                      async (model) =>
                        openai.chat.completions.create({
                          model,
                          store: false,
                          messages: [
                            {
                              role: "system",
                              content: `Jesteś ekspertem ds. żywienia. Zwracaj TYLKO JSON bez żadnego dodatkowego tekstu.`,
                            },
                            {
                              role: "user",
                              content: `Podaj wartości odżywcze na 100g dla składnika: "${ingredient.name}"

Zwróć dokładnie ten JSON (liczby całkowite lub z jednym miejscem po przecinku):
{"caloriesPer100g": liczba, "proteinPer100g": liczba, "fatPer100g": liczba, "carbsPer100g": liczba, "fiberPer100g": liczba}`,
                            },
                          ],
                          response_format: { type: "json_object" },
                          max_completion_tokens: 350,
                        }),
                    );
                    track(response);

                    const content =
                      response.choices[0]?.message?.content || "{}";
                    const data = JSON.parse(content);

                    const fields = [
                      "caloriesPer100g",
                      "proteinPer100g",
                      "fatPer100g",
                      "carbsPer100g",
                      "fiberPer100g",
                    ];
                    if (
                      !fields.every(
                        (k) => Number.isFinite(data[k]) && data[k] >= 0,
                      )
                    )
                      throw new AiError(422, "AI_INVALID");
                    return Object.fromEntries(
                      fields.map((k) => [k, String(data[k])]),
                    );
                  },
                  async (tx, data) => {
                    const rows = await tx
                      .update(ingredients)
                      .set(data)
                      .where(
                        and(
                          eq(ingredients.id, ingredient.id),
                          eq(ingredients.name,ingredient.name),
                          eq(ingredients.userId, userId),
                          isNull(ingredients.caloriesPer100g),
                          isNull(ingredients.fatPer100g),
                          isNull(ingredients.proteinPer100g),
                          isNull(ingredients.carbsPer100g),
                        ),
                      )
                      .returning({ id: ingredients.id });
                    if (!rows.length)
                      throw new AiError(409, "INGREDIENT_CHANGED");
                  },
                );
                updated++;
              } catch (err) {
                if (err instanceof AiError && err.status === 429) {
                  limited = true;
                  return;
                }
                errors.push(ingredient.name);
              }
            }),
          );

          if (limited) break;
          // Small delay between batches
          if (i + BATCH < missing.length) {
            await new Promise((r) => setTimeout(r, 500));
          }
        }

        res.json({ updated, total: missing.length, errors, limited });
      } catch (error) {
        console.error("Error filling nutrition:", error);
        res.status(500).json({ error: "Failed to fill nutrition values" });
      }
    },
  );

  app.post(
    "/api/ai/recipe-chat",
    requireAuth,
    aiRateLimiter,
    chatHandler(true),
  );

  // Generate production plan export data
  app.get(
    "/api/production-plans/:id/export",
    requireAuth,
    async (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        const plan: ProductionPlanWithDetails | undefined =
          await storage.getProductionPlan(id, req.session.userId!);

        if (!plan) {
          return res.status(404).json({ error: "Production plan not found" });
        }

        interface ScaledIngredient {
          name: string;
          originalQuantity: number;
          scaledQuantity: number;
          unit: string;
        }

        interface ScaledRecipe {
          recipeName: string;
          targetWeight: string;
          targetUnit: string;
          scaleFactor: number;
          ingredients: ScaledIngredient[];
          instructions: string[];
        }

        // Calculate scaled ingredients for each recipe
        const scaledRecipes: ScaledRecipe[] = plan.productionPlanRecipes.map(
          (pr) => {
            const recipe = pr.recipe;
            const targetWeightG =
              pr.targetUnit === "kg"
                ? parseFloat(pr.targetWeight) * 1000
                : parseFloat(pr.targetWeight);

            const baseWeight = getRecipeBaseWeightGrams(recipe);
            const scaleFactor = baseWeight > 0 ? targetWeightG / baseWeight : 1;
            const scaledIngredients: ScaledIngredient[] =
              expandRecipeToBaseIngredients(recipe, 1).map((line) => ({
                name: line.ingredientName,
                originalQuantity: line.quantity,
                scaledQuantity:
                  Math.round(line.quantity * scaleFactor * 100) / 100,
                unit: line.unit,
              }));

            return {
              recipeName: recipe.name,
              targetWeight: pr.targetWeight,
              targetUnit: pr.targetUnit,
              scaleFactor: Math.round(scaleFactor * 100) / 100,
              ingredients: scaledIngredients,
              instructions: recipe.instructions || [],
            };
          },
        );

        // Aggregate all ingredients
        const aggregatedIngredients: Record<
          string,
          {
            name: string;
            totalQuantity: number;
            unit: string;
            recipes: string[];
          }
        > = {};

        scaledRecipes.forEach((sr: ScaledRecipe) => {
          sr.ingredients.forEach((ing: ScaledIngredient) => {
            const key = `${ing.name}-${ing.unit}`;
            if (!aggregatedIngredients[key]) {
              aggregatedIngredients[key] = {
                name: ing.name,
                totalQuantity: 0,
                unit: ing.unit,
                recipes: [],
              };
            }
            aggregatedIngredients[key].totalQuantity += ing.scaledQuantity;
            if (!aggregatedIngredients[key].recipes.includes(sr.recipeName)) {
              aggregatedIngredients[key].recipes.push(sr.recipeName);
            }
          });
        });

        const ingredientList = Object.values(aggregatedIngredients).sort(
          (a, b) => a.name.localeCompare(b.name),
        );

        res.json({
          planName: plan.name,
          planDescription: plan.description,
          createdAt: plan.createdAt,
          recipes: scaledRecipes,
          ingredientList,
        });
      } catch (error) {
        console.error("Error exporting production plan:", error);
        res.status(500).json({ error: "Failed to export production plan" });
      }
    },
  );
}
