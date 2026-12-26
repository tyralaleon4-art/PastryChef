import {
  annualPlan,
  subscriptionInfo,
  type SubscriptionStatus,
} from "./subscription";
export type Kind = "standard" | "paid" | "vip";
export type Access = {
  role: string;
  accessKind?: Kind;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
};
type Client = Access & {
  createdAt: string | null;
  trialStartedAt?: string | null;
  convertedAt?: string | null;
  username: string;
  displayName: string | null;
  email: string | null;
};
export type Change = {
  id: string;
  actor: string;
  target: string;
  before: Access | null;
  after: Access | null;
  createdAt: string;
};
export type Notice = { id: string; body: string; expiresAt: string };
export const zone = "Europe/Warsaw";
export const dateKey = (value: string | Date) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(new Date(value));
export function extendDate(
  current: string,
  days: number,
  today = dateKey(new Date()),
) {
  const start = new Date((current > today ? current : today) + "T12:00:00Z");
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0, 10);
}
export function endWarsaw(day: string) {
  const midnight = Date.parse(day + "T00:00:00Z") + 86400000;
  const offset = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hourCycle: "h23",
      hour: "2-digit",
    }).format(midnight),
  );
  return new Date(midnight - offset * 3600000 - 1).toISOString();
}
export const filters = [
  "all",
  "trial",
  "active",
  "vip",
  "unlimited",
  "paid",
  "soon",
  "new",
  "expired",
  "canceled",
  "admin",
] as const;
export type Filter = (typeof filters)[number];
export function matches(
  u: Client,
  filter: Filter,
  query = "",
  now = Date.now(),
) {
  if (
    ![u.username, u.displayName, u.email].some((v) =>
      v?.toLowerCase().includes(query.trim().toLowerCase()),
    )
  )
    return false;
  if (filter === "all") return true;
  const { status, warning } = subscriptionInfo(u, now);
  if (status === "admin") return filter === "admin";
  if (filter === "new")
    return (
      !!u.createdAt &&
      Date.parse(u.createdAt) <= now &&
      Date.parse(u.createdAt) >= now - 7 * 86400000
    );
  if (filter === "soon") return !!warning;
  if (status !== "active") return status === filter;
  if (filter === "vip") return u.accessKind === "vip";
  if (filter === "unlimited")
    return u.accessKind !== "vip" && !u.subscriptionExpiresAt;
  if (filter === "paid") return u.accessKind === "paid";
  return (
    filter === "active" && u.accessKind !== "vip" && !!u.subscriptionExpiresAt
  );
}
export function indicators(users: Client[], now = Date.now()) {
  const trials = users.filter((u) => u.role === "user" && u.trialStartedAt);
  const converted = trials.filter((u) => u.convertedAt).length;
  const paid = users.filter(
    (u) => matches(u, "paid", "", now) && u.subscriptionExpiresAt,
  ).length;
  return {
    tracked: trials.length,
    converted,
    annual: annualPlan.vat === "pending" ? null : paid * annualPlan.price,
  };
}
