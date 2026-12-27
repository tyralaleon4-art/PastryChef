import { TestCheckout } from "./test-checkout";
import { Link, useSearch } from "wouter";
import { CalendarDays, Check, ArrowRight } from "lucide-react";
import {
  annualPlan,
  planPrice,
  rate,
  taxNote,
  subscriptionInfo,
} from "@shared/subscription";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/i18n";
import { Button } from "./ui/button";
import { Contact } from "./subscription-contact";

const preview = import.meta.env.DEV;
function Price({ pl, large = false }: { pl: boolean; large?: boolean }) {
  return (
    <div>
      <p
        className={
          large
            ? "text-3xl sm:text-4xl font-bold tracking-tight"
            : "font-semibold"
        }
      >
        {preview ? (
          <>
            {rate("month", pl)}
            <span className="block my-3">{rate("year", pl)}</span>
            <span className="block text-base font-medium text-[#edc4a5]">
              {pl
                ? "Plan roczny: 57,50 zł/mies. Oszczędzasz 258 zł."
                : "Yearly: PLN 57.50/mo. Save PLN 258."}
            </span>
          </>
        ) : (
          planPrice(pl, preview)
        )}
      </p>
      <p className="text-xs mt-1 opacity-80">{taxNote(pl, preview)}</p>
    </div>
  );
}
function terms(pl: boolean) {
  if (preview)
    return pl
      ? "Po 30 dniach bez opłat sam wybierasz plan. Odnowienie tylko za Twoją zgodą."
      : "Choose a plan after your free trial. Auto-renewal requires your consent.";
  return pl
    ? "Administrator przedłuża dostęp na Twoją prośbę. Bez automatycznych opłat."
    : "The administrator renews access on request. No automatic charges.";
}
export function Pricing({ pl, signup }: { pl: boolean; signup: string }) {
  const features = pl
    ? [
        "Prywatna baza składników i receptur",
        "Półprodukty i przeliczanie porcji",
        "Food Cost i kalkulacja ceny sprzedaży",
        "Plany produkcji i listy zakupów",
        "Karty PDF i informacje o alergenach",
      ]
    : [
        "Private ingredients and recipes",
        "Components and recipe scaling",
        "Food costs and selling prices",
        "Production plans and shopping lists",
        "PDF sheets and allergen details",
      ];
  return (
    <section
      id="pricing"
      className="mx-auto w-[90%] max-w-[1050px] pb-14 lg:pb-20"
    >
      <div className="rounded-3xl bg-[#2B1B17] text-[#fffdfa] grid md:grid-cols-2 gap-7 p-6 sm:p-10 lg:p-14">
        <div className="space-y-5">
          <p className="text-[#e5b992] uppercase text-xs tracking-widest font-mono">
            {pl ? "Cennik • Pastry Pro" : "Pricing • Pastry Pro"}
          </p>
          <h2 className="text-2xl font-semibold tracking-tight">
            {preview
              ? pl
                ? "Dwa plany, pełny dostęp"
                : "Two plans, full access"
              : pl
                ? "Dostęp do Pastry Pro"
                : "Pastry Pro access"}
          </h2>
          <Price pl={pl} large />
          <p className="text-sm text-[#e5d6cc] leading-relaxed">{terms(pl)}</p>
          <Button
            asChild
            className="bg-[#f7f3ee] text-[#2b1b17] hover:bg-[#efd8c2] h-12 rounded-xl w-full sm:w-auto font-semibold whitespace-normal px-2 sm:px-4"
          >
            <Link href={signup}>
              {pl
                ? `Wypróbuj za darmo przez ${annualPlan.trialDays} dni`
                : `Try free for ${annualPlan.trialDays} days`}
              <ArrowRight />
            </Link>
          </Button>
          <p className="text-sm text-[#e5d6cc]">
            {pl ? "Bez podawania karty." : "No card required."}
          </p>
        </div>
        <div className="md:pl-9 md:border-l border-t md:border-t-0 border-white/20 pt-6 md:pt-0 self-center">
          <h3 className="font-semibold text-lg">
            {pl ? "W pakiecie" : "What’s included"}
          </h3>
          <ul className="space-y-4 mt-5">
            {features.map((f) => (
              <li
                key={f}
                className="flex gap-3 items-start text-sm sm:text-base"
              >
                <Check className="text-[#e5b992] shrink-0" size={20} />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
const labels = {
  pl: {
    active: "Aktywna",
    trial: "Okres próbny",
    expired: "Dostęp wygasł",
    canceled: "Subskrypcja anulowana",
    admin: "Administrator",
    demo: "Demo",
  },
  en: {
    active: "Active",
    trial: "Trial",
    expired: "Access expired",
    canceled: "Subscription canceled",
    admin: "Administrator",
    demo: "Demo",
  },
};
function remaining(pl: boolean, n: number) {
  return pl
    ? n === 1
      ? "Został 1 dzień"
      : `Pozostało dni: ${n}`
    : `${n} day${n === 1 ? "" : "s"} left`;
}
export function SubscriptionNotice() {
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  const search = useSearch();
  if (
    !user ||
    (location.pathname === "/settings" &&
      new URLSearchParams(search).get("tab") === "subscription")
  )
    return null;
  const { warning, days } = subscriptionInfo(user);
  if (!warning || !days) return null;
  return (
    <div
      role="status"
      className={`px-4 py-3 text-sm print:hidden ${warning === 1 ? "bg-destructive/10 text-destructive" : warning === 3 ? "bg-orange-100 text-orange-950" : "bg-muted"}`}
    >
      <Link
        className="flex items-center flex-wrap gap-2"
        href="/settings?tab=subscription"
      >
        <CalendarDays size={16} />
        {pl ? "Dostęp do Pastry Pro" : "Pastry Pro access"} ·{" "}
        {remaining(pl, days)}{" "}
        <span className="underline font-semibold">
          {pl ? "Jak przedłużyć?" : "How to renew"}
        </span>
      </Link>
    </div>
  );
}
export function MySubscription() {
  const { user } = useAuth();
  const { language } = useI18n();
  const pl = language === "pl";
  if (!user) return null;
  const { status, until, days, blocked, warning } = subscriptionInfo(user);
  return (
    <section className="rounded-xl border bg-card p-5 space-y-4 text-left shadow-sm min-w-0">
      <h2 className="font-bold text-xl flex gap-2 items-center">
        <CalendarDays size={20} />
        {pl ? "Moja subskrypcja" : "My subscription"}
      </h2>
      <div
        role="status"
        className={`p-4 rounded-lg space-y-1 ${blocked ? "bg-destructive/10 text-destructive" : warning ? "bg-orange-100 text-orange-950" : "bg-muted"}`}
      >
        <p className="font-semibold">{labels[language][status]}</p>
        {status === "demo" ? (
          <p>
            {pl
              ? "Podgląd bez zapisu. Demo nie zużywa okresu próbnego."
              : "Read-only preview. Demo does not use your free trial."}
          </p>
        ) : (
          <>
            {until && (
              <p className="text-sm">
                {blocked
                  ? pl
                    ? "Termin na koncie: "
                    : "Date on account: "
                  : pl
                    ? "Dostęp do: "
                    : "Access until: "}
                {until.toLocaleString(pl ? "pl-PL" : "en-GB", {
                  dateStyle: "medium",
                  timeStyle: "long",
                })}
              </p>
            )}
            {blocked ? (
              <p className="text-sm">
                {pl
                  ? "Dane pracowni są zablokowane. Możesz nadal poprosić o pomoc lub odnowienie."
                  : "Kitchen data is locked. You can still request help or renewal."}
              </p>
            ) : (
              <p>
                {days === null
                  ? pl
                    ? "Dostęp bezterminowy"
                    : "No expiry"
                  : remaining(pl, days)}
              </p>
            )}
          </>
        )}
      </div>
      {status !== "admin" && status !== "demo" && (
        <>
          {!preview && (
            <>
              <Price pl={pl} />
              <p className="text-sm text-muted-foreground">{terms(pl)}</p>
            </>
          )}
          {preview &&
            user.accessKind !== "vip" &&
            status !== "canceled" &&
            (until || blocked) && <TestCheckout pl={pl} />}
          <Contact pl={pl} />
        </>
      )}
    </section>
  );
}
