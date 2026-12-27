export type BaseItem = {
  id: string;
  name: string;
  category: string;
  unit: string;
  price: number;
  weight: number | null;
  allergens: string[];
};
export type GiftPart = {
  id: string;
  name: string;
  description: string | null;
  instructions: string[];
  servings: number | null;
  totalYieldGrams: string | null;
  lines: { item: BaseItem; quantity: string; unit: string }[];
  children: { id: string; quantity: string; unit: string }[];
};
export type Gift = {
  id: string;
  name: string;
  parts: GiftPart[];
  auto: boolean;
};
export type StarterKit = { items: BaseItem[]; gifts: Gift[] };
export type StarterDashboard = StarterKit & {
  version: number;
  sources: { id: string; name: string }[];
  targets: { id: string; username: string; role: string }[];
};
export type Summary = {
  name: string;
  items: number;
  recipes: number;
  skipped: number;
  free: string[];
  conflicts: string[];
};
export type Preview = { rows: Summary[]; stamp: string };
