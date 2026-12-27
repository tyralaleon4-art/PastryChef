export const subscriptionStatuses = [
  "trial",
  "active",
  "expired",
  "canceled",
] as const;
export type SubscriptionStatus = (typeof subscriptionStatuses)[number];

export function accessExpired(
  account: {
    role: string;
    subscriptionStatus?: SubscriptionStatus;
    subscriptionExpiresAt?: Date | string | null;
  },
  now = Date.now(),
) {
  return (
    account.role !== "admin" &&
    (account.subscriptionStatus === "expired" ||
      account.subscriptionStatus === "canceled" ||
      (account.subscriptionExpiresAt != null &&
        new Date(account.subscriptionExpiresAt).getTime() < now))
  );
}

export const annualPlan: {
  price: number;
  vat: "pending" | "gross" | "exempt";
  trialDays: number;
  contact: string;
} = {
  price: 690,
  vat: "pending",
  trialDays: 30,
  contact: "",
};
export const plans = { month: 79, year: annualPlan.price } as const;
export type Plan = keyof typeof plans;
export function rate(plan:Plan,pl:boolean) {
  return `${plans[plan]} ${pl ? (plan==='year'?'zł co rok':'zł co miesiąc'):(plan==='year'?'PLN per year':'PLN per month')}`;
}
export function billingDate(seconds:number,pl:boolean) {
  return new Intl.DateTimeFormat(pl?'pl-PL':'en-GB',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Warsaw'}).format(seconds*1000);
}
export function planPrice(pl: boolean, preview: boolean) {
  const { price, vat } = annualPlan;
  if (vat === "pending" && !preview)
    return pl
      ? "Cena do ustalenia z administratorem"
      : "Contact the administrator for pricing";
  const amount = new Intl.NumberFormat(pl ? "pl-PL" : "en-GB", {
    style: "currency",
    currency: "PLN",
    minimumFractionDigits: 0,
  }).format(price);
  return `${amount} ${pl ? "rocznie" : "per year"}`;
}
export function taxNote(pl: boolean, preview: boolean) {
  if (annualPlan.vat === "pending")
    return preview
      ? pl
        ? "Tryb testowy • VAT do potwierdzenia"
        : "Test mode • VAT pending confirmation"
      : "";
  return annualPlan.vat === "gross"
    ? pl
      ? "Cena zawiera VAT"
      : "VAT included"
    : pl
      ? "Zwolnienie z VAT"
      : "VAT exempt";
}
export function subscriptionInfo(
  account: Parameters<typeof accessExpired>[0] & { isDemo?: boolean },
  now = Date.now(),
) {
  const status =
    account.role === "admin"
      ? "admin"
      : account.isDemo || account.role === "demo"
        ? "demo"
        : account.subscriptionStatus === "canceled"
          ? "canceled"
          : accessExpired(account, now)
            ? "expired"
            : (account.subscriptionStatus ?? "active");
  const until =
    status === "admin" || status === "demo" || !account.subscriptionExpiresAt
      ? null
      : new Date(account.subscriptionExpiresAt);
  const blocked = status === "canceled" || status === "expired";
  const days = blocked
    ? 0
    : until
      ? Math.max(1, Math.ceil((until.getTime() - now) / 86400000))
      : null;
  const warning =
    days === null || days > 7 || blocked
      ? null
      : days <= 1
        ? 1
        : days <= 3
          ? 3
          : 7;
  return { status, until, days, warning, blocked } as const;
}
export type SubscriptionRequest = {
  userId: string;
  requestId: string;
  message: string;
  reply: string | null;
  createdAt: string;
};
