export const maxPortions = 1_000_000;

export function portionCount(value: string) {
  if (!/^\d{1,7}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 && n <= maxPortions ? n : null;
}

export function portionScale(base: string, target: string) {
  const from = portionCount(base);
  const to = portionCount(target);
  if (!from || !to) return null;
  return { from, to, factor: to / from };
}

// Keep fractional pieces and small weights visible without rounding the calculations.
export function portionQuantity(n: number) {
  return String(
    n > 0 && n < 0.001 ? Number(n.toPrecision(3)) : Number(n.toFixed(3)),
  );
}

// Keep the full ratio for pricing. Round only the label in the form and PDF.
export function batchPortions(base: number | null | undefined, factor: number, override?: string) {
  const manual = Number(override);
  if (Number.isFinite(manual) && manual > 0) return manual;
  return base && factor > 0 ? base * factor : undefined;
}
