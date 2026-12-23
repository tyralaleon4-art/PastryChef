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

function nameScore(a: string, b: string): number {
  if (a === b) return 100;
  if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return 80;
  const words = a.split(" ").filter(word => word.length >= 3);
  const otherWords = b.split(" ");
  if (words.some(word => otherWords.includes(word))) return 60;
  // Bounded edit distance catches small spelling errors, not arbitrary short names.
  const limit = Math.min(a.length, b.length) >= 8 ? 2 : 1;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > limit) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    if (Math.min(...current) > limit) return 0;
    previous = current;
  }
  return previous[b.length] <= limit ? 50 : 0;
}

export function findSimilarIngredients(
  candidates: IngredientCandidate[],
  input: { name: string; unit: string; supplier?: string; excludeId?: string },
): IngredientSuggestion[] {
  const name = normalizeIngredientText(input.name);
  if (name.length < 2) return [];
  return candidates.filter(item => item.id !== input.excludeId).map(item => {
    const candidateName = normalizeIngredientText(item.name);
    const score = nameScore(name, candidateName);
    const sameUnit = normalizeIngredientText(item.unit) === normalizeIngredientText(input.unit);
    const sameSupplier = normalizeIngredientText(item.supplier || "") === normalizeIngredientText(input.supplier || "");
    return {
      ...item, sameUnit, sameSupplier, exactName: candidateName === name,
      score: score ? score + (sameUnit ? 10 : 0) + (sameSupplier ? 10 : 0) : 0,
    };
  }).filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "pl") || a.id.localeCompare(b.id))
    .slice(0, 6)
    .map(({ score, ...item }) => item);
}
