import type { Studio } from "./studio";
export const steps = [
  "name",
  "logo",
  "rate",
  "margin",
  "prices",
  "recipe",
  "quote",
] as const;
export type Step = (typeof steps)[number];
export type Progress = {
  hidden: boolean;
  skipped: Step[];
  prices: boolean;
  quote: boolean;
};
export type Action =
  | { action: "hide"; value: boolean }
  | { action: "skip"; step: Step; value: boolean }
  | { action: "prices"; id: string; price: number }
  | { action: "quote"; id: string; net: number };
export function statuses(studio: Studio, hasRecipe: boolean, state: Progress) {
  const done: Record<Step, boolean> = {
    name: !!studio.name.trim(),
    logo: !!studio.logo,
    rate: studio.hourlyRate > 0,
    margin: studio.margin !== null,
    prices: state.prices,
    recipe: hasRecipe,
    quote: state.quote,
  };
  return steps.map((step) => ({
    step,
    done: done[step],
    skipped: !done[step] && state.skipped.includes(step),
  }));
}
