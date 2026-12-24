import { z } from "zod";

export const photoUnits = ["g", "kg", "ml", "l", "pcs"] as const;
const name = z.string().trim().max(200);
const instructions = z.array(z.string().trim().max(3000)).max(80);
export const photoRead = z.object({
  name,
  instructions,
  ingredients: z
    .array(
      z.object({
        name,
        quantity: z.number().positive().finite().nullable(),
        unit: z.enum(photoUnits).nullable(),
        uncertain: z.boolean(),
        source: z.string().max(400),
      }),
    )
    .min(1)
    .max(80),
});
export type PhotoRead = z.infer<typeof photoRead>;
export const photoSave = z.object({
  confirmed: z.literal(true),
  name: name.min(1),
  instructions,
  ingredients: z
    .array(
      z.object({
        quantity: z
          .string()
          .regex(/^\d{1,7}(\.\d{1,3})?$/)
          .refine((v) => Number(v) > 0),
        unit: z.enum(photoUnits),
        ingredientId: z.string().min(1).max(100).nullable(),
        name: name.min(1),
        price: z
          .string()
          .regex(/^\d{1,6}(\.\d{1,4})?$/)
          .optional(),
      }),
    )
    .min(1)
    .max(80),
});
