import { z } from "zod";
const amount = (limit: number) =>
  z
    .number()
    .finite()
    .min(0)
    .max(limit)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-7);
export const studioSchema = z
  .object({
    name: z
      .string()
      .trim()
      .max(90)
      .regex(/^[^\x00-\x1f]*$/),
    hourlyRate: amount(99999.99),
    margin: amount(99.99).nullable(),
    logo: z
      .string()
      .max(80000)
      .regex(/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/)
      .nullable(),
  })
  .strict();
export type Studio = z.infer<typeof studioSchema>;
export const noStudio: Studio = {
  name: "",
  hourlyRate: 0,
  margin: null,
  logo: null,
};
