import { z } from "zod";
export const kinds = ["recipe", "invoice", "chat", "ingredient"] as const;
export type Kind = (typeof kinds)[number];
const cap = z.number().int().min(0).max(100000);
export const caps = z
  .object({ recipe: cap, invoice: cap, chat: cap, ingredient: cap })
  .strict();
export type Caps = z.infer<typeof caps>;
export const defaults = {
  trial: { recipe: 5, invoice: 2, chat: 20, ingredient: 20 },
  active: { recipe: 50, invoice: 30, chat: 150, ingredient: 100 },
};
export type Usage = {
  plan: keyof typeof defaults;
  renew: string | null;
  trialEnd:string|null;
  knownUsd?:number;
  limits: Caps;
  custom: boolean;
  used: Caps;
  pending: Caps;
  usd?: number | null;
  tokens?: number;
  unpriced?: number;
};
export function period(trial: boolean, now = new Date()) {
  if (trial) return { key: "trial", renew: null };
  const key = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
  }).format(now);
  const [year, month] = key.split("-").map(Number);
  return {
    key,
    renew: new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10),
  };
}
