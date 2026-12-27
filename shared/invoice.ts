import { z } from "zod";
import { normalizeIngredientText as key } from "./ingredient-similarity";
const field = z.string().trim().max(32);
const numberField = z
  .union([field, z.number().finite(), z.null()])
  .transform((x) => String(x ?? ""));
export const invoiceLine = z.object({
  name: z.string().trim().max(200),
  quantity: numberField,
  size: numberField,
  unit: z.enum(["g", "kg", "l", "ml", "pcs", ""]),
  unitNet: numberField,
  discount: numberField,
  net: numberField,
  vat: numberField,
  gross: numberField,
  uncertain: z.boolean(),
  nonFood: z.boolean(),
});
export const invoiceRead = z.object({
  currency: z.literal("PLN"),
  lines: z.array(invoiceLine).min(1).max(80),
});
export type Invoice = z.infer<typeof invoiceRead>;
export type Basis = "net" | "gross";
export function decimal(value: string) {
  const raw = value.trim();
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d{1,6})?$/.test(raw))
    return NaN;
  return Number(raw.replace(/\s/g, "").replace(",", "."));
}
const money = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export function calculateLine(line: Invoice["lines"][number], basis: Basis) {
  const quantity = decimal(line.quantity),
    size = decimal(line.size),
    vat = decimal(line.vat),
    discount = decimal(line.discount || "0");
  // Billed amount in kg (1 l = 1 kg), or in pieces for "pcs" lines.
  const factor = { kg: 1, l: 1, pcs: 1, g: 0.001, ml: 0.001, "": NaN }[line.unit];
  const kg = quantity * size * factor;
  // Totals already include discounts. A pre-discount unit price is optional.
  const listed = line.unitNet
    ? money(decimal(line.unitNet) * quantity * (1 - discount / 100))
    : undefined;
  const rate = 1 + vat / 100;
  const net = line.net
    ? decimal(line.net)
    : (listed ?? money(decimal(line.gross) / rate));
  const gross = line.gross ? decimal(line.gross) : money(net * rate);
  const mismatch =
    (listed !== undefined && Math.abs(listed - net) > 0.011) ||
    Math.abs(money(net * rate) - gross) > 0.011;
  const price = Number(((basis === "gross" ? gross : net) / kg).toFixed(4));
  const valid =
    [kg, net, gross, price, quantity, size].every(
      (n) => Number.isFinite(n) && n > 0,
    ) &&
    price < 1e6 &&
    vat >= 0 &&
    vat <= 100 &&
    discount >= 0 &&
    discount < 100 &&
    (listed === undefined || listed > 0) &&
    !mismatch;
  return { kg, price, net, gross, valid, mismatch };
}
export const invoiceSave = z
  .object({
    confirmed: z.literal(true),
    requestId: z.string().uuid(),
    owner: z.string().min(1),
    basis: z.enum(["net", "gross"]),
    rows: z
      .array(
        z.object({
          line: invoiceLine,
          id: z.string().min(1).max(100).nullable(),
          name: z.string().trim().min(1).max(200),
          oldPrice: z.number().finite().nonnegative().nullable(),
        }),
      )
      .min(1)
      .max(80),
  })
  .refine((v) =>
    v.rows.every(
      (r) =>
        !!key(r.name) &&
        calculateLine(r.line, v.basis).valid &&
        (r.id === null) === (r.oldPrice === null),
    ),
  );
