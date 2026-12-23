export interface PublicRecipe {
  name: string;
  ingredients: string[];
  allergens: string[];
  isVegan: boolean;
  isGlutenFree: boolean;
  isLactoseFree: boolean;
}

type Component = {
  name: string | null;
  allergens: string[] | null;
  vegan: boolean | null;
  glutenFree: boolean | null;
  lactoseFree: boolean | null;
};

export interface PublicRecipeRow {
  product: string;
  part: Component;
  ingredient: Component | null;
  incomplete: boolean;
}

function distinct(values: string[]) {
  const names = new Map<string, string>();
  for (const value of values) {
    const trimmed = value.trim().normalize();
    if (trimmed) names.set(trimmed.toLowerCase(), trimmed);
  }
  return Array.from(names.values()).sort((a,b) => a.localeCompare(b, 'pl'));
}

export function publicRecipe(rows: PublicRecipeRow[]): PublicRecipe | undefined {
  if (!rows.length || rows.some(row => row.incomplete)) return;
  const components = rows.flatMap(row => row.ingredient ? [row.part, row.ingredient] : [row.part]);
  const ingredients = distinct(rows.map(row => row.ingredient?.name ?? ''));
  const allergens = distinct(components.flatMap(item => item.allergens ?? []));
  const labels = allergens.join(' ').toLowerCase();
  const milk = /milk|dairy|mleko|mlek[aou]|mlecz|nabiał|laktoz|lactose/.test(labels);
  const animal = milk || /egg|jaj|fish|ryb|crustacean|skorupiak|mollus|mięczak|shellfish/.test(labels);
  const gluten = /gluten|wheat|barley|rye|pszen|jęczmie|żyto/.test(labels);
  const confirmed = ingredients.length > 0 && components.every(c => Array.isArray(c.allergens));
  return {
    name: rows[0].product, ingredients, allergens,
    isVegan: confirmed && !animal && components.every(c => c.vegan === true),
    isGlutenFree: confirmed && !gluten && components.every(c => c.glutenFree === true),
    isLactoseFree: confirmed && !milk && components.every(c => c.lactoseFree === true),
  };
}
