export type IngredientCandidate = {
  id: string;
  name: string;
  unit: string;
  supplier: string | null;
};

export type IngredientSuggestion = IngredientCandidate & {
  sameUnit: boolean;
  sameSupplier: boolean;
  exactName: boolean;
};

export function normalizeIngredientText(value: string): string {
  return value.toLowerCase().replace(/ł/g, "l").normalize("NFD")
    .replace(new RegExp("\\p{M}", "gu"), "").replace(new RegExp("[^\\p{L}\\p{N}]+", "gu"), " ").trim().replace(/\s+/g, " ");
}

export function findSimilarIngredients(
  candidates: IngredientCandidate[],
  input: { name: string; unit: string; supplier?: string; excludeId?: string },
): IngredientSuggestion[] {
  const name = normalizeIngredientText(input.name);
  if (name.length < 2) return [];
  const unit = normalizeIngredientText(input.unit);
  const supplier = normalizeIngredientText(input.supplier ?? "");
  const priority = (item: IngredientSuggestion) => Number(item.sameUnit) + Number(item.sameSupplier);
  return candidates
    .filter(item => item.id !== input.excludeId && normalizeIngredientText(item.name) === name)
    .map(item => ({
      ...item,
      exactName: true,
      sameUnit: normalizeIngredientText(item.unit) === unit,
      sameSupplier: normalizeIngredientText(item.supplier ?? "") === supplier,
    }))
    .sort((a, b) => priority(b) - priority(a) || a.name.localeCompare(b.name, "pl") || a.id.localeCompare(b.id))
    .slice(0, 6);
}
