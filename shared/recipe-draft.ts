import { z } from "zod";
const line = z.object({ quantity: z.string(), unit: z.string() });
export const recipeDraft = z.object({
  name: z.string(),
  description: z.string(),
  categoryId: z.string(),
  servings: z.string().max(7).optional(),
  totalYieldGrams: z.string(),
  isVegan: z.boolean(),
  isGlutenFree: z.boolean(),
  isLactoseFree: z.boolean(),
  instructions: z.array(z.string()),
  recipeIngredients: z.array(line.extend({ ingredientId: z.string() })),
  recipeSubrecipes: z.array(line.extend({ childRecipeId: z.string() })),
});
export type RecipeDraft = z.infer<typeof recipeDraft>;
