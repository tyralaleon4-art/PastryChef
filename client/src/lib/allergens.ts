/**
 * Translated allergen names without repeats. Ingredients can hold the same
 * allergen in Polish ("Mleko", picked in the form) and English ("Milk", filled by AI).
 */
export function allergenLabels(allergens: string[] | null | undefined, t: (key: string) => string): string[] {
  const labels = (allergens ?? []).map((allergen) => {
    const key = `allergens.${allergen}`;
    const translated = t(key);
    return translated === key ? allergen : translated;
  });
  return Array.from(new Set(labels));
}
