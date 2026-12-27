import { terms } from "@shared/terms";
import { billingDate, rate, plans, type Plan } from "@shared/subscription";
import { seller, termsVersion } from "@shared/legal";
import { type Mail } from "./mail";

export const events = [
  "scheduled",
  "paid",
  "renewed",
  "reminder",
  "failed",
  "stopped",
  "ended",
] as const;
export type EventKind = (typeof events)[number];
export function billingMessage(
  kind: EventKind,
  plan: Plan,
  at: number,
  pl: boolean,
  origin: string,
): Mail {
  const date = billingDate(at, pl),
    price = rate(plan, pl);
  const copy: Record<EventKind, [string, string]> = pl
    ? {
        scheduled: [
          "Subskrypcja potwierdzona",
          `Dziś 0 zł. Pierwsza automatyczna płatność: ${date}.`,
        ],
        paid: [
          "Płatność potwierdzona",
          `Opłacono ${plans[plan]} zł. Dostęp do ${date}.`,
        ],
        renewed: [
          "Subskrypcja odnowiona",
          `Opłacono ${plans[plan]} zł za kolejny okres. Dostęp do ${date}.`,
        ],
        reminder: [
          "Przypomnienie o płatności",
          `Termin automatycznej opłaty ${plans[plan]} zł: ${date}.`,
        ],
        failed: [
          "Płatność wymaga uwagi",
          `Nie potwierdziliśmy opłaty ${plans[plan]} zł. Sprawdź płatność w ustawieniach. Stripe może ponowić próbę. Nie zamawiaj drugiego planu.`,
        ],
        stopped: [
          "Odnowienie wyłączone",
          `Nie pobierzemy opłaty za następny okres. Dostęp do ${date}.`,
        ],
        ended: [
          "Subskrypcja zakończona",
          "Automatyczne odnowienia są wyłączone. W ustawieniach możesz wybrać nowy plan.",
        ],
      }
    : {
        scheduled: [
          "Subscription confirmed",
          `Nothing due today. First automatic charge: ${date}.`,
        ],
        paid: [
          "Payment confirmed",
          `Paid PLN ${plans[plan]}. Access until ${date}.`,
        ],
        renewed: [
          "Subscription renewed",
          `Paid PLN ${plans[plan]} for the next period. Access until ${date}.`,
        ],
        reminder: [
          "Upcoming payment",
          `Automatic payment of PLN ${plans[plan]} due on ${date}.`,
        ],
        failed: [
          "Payment needs attention",
          `Payment of PLN ${plans[plan]} not confirmed. Check your settings. Stripe may retry. Do not buy a second plan.`,
        ],
        stopped: [
          "Renewal turned off",
          `No next renewal. Access until ${date}.`,
        ],
        ended: [
          "Subscription ended",
          "Auto-renewal is off. Choose a new plan in settings.",
        ],
      };
  const [subject, line] = copy[kind];
  const lines = [
    line,
    `Pastry Pro • ${price} • ${pl ? "czas polski" : "Warsaw time"}`,
  ];
  if (kind === "renewed" || kind === "paid")
    lines.push(
      pl
        ? `Kolejna płatność: ${date}, jeśli nie wyłączysz odnowienia.`
        : `Next charge: ${date} unless canceled.`,
    );
  if (!["ended", "stopped"].includes(kind))
    lines.push(
      pl
        ? "Wyłącz odnowienie przed następną płatnością w Ustawienia → Moja subskrypcja."
        : "Turn off renewal before your next payment in Settings → My subscription.",
    );
  if (kind === "scheduled" || kind === "paid")
    lines.push(
      pl
        ? `Wybrano automatyczne odnowienie i rozpoczęcie usługi w podanym terminie. Regulamin ${termsVersion}. Konsument może odstąpić w ciągu 14 dni od zawarcia umowy, pisząc na ${seller.email}. Za usługę rozpoczętą na żądanie może należeć się proporcjonalna zapłata.`
        : `Automatic renewal and the stated start date were requested. Terms ${termsVersion}. Consumers can withdraw within 14 days of contracting by emailing ${seller.email}. Proportional payment may apply to service started on request.`,
    );
  if (kind === "scheduled" || kind === "paid")
    lines.push(
      ...terms(pl, [seller.name, seller.address].join(", ")).flatMap(
        ([title, paragraphs]) => [title, ...paragraphs],
      ),
    );
  return {
    subject: `[TEST] ${subject}`,
    lines,
    button: {
      label: pl ? "Moja subskrypcja" : "My subscription",
      url: origin + "/settings?tab=subscription",
    },
    note: pl
      ? "Symulacja Stripe. Nie pobrano prawdziwych pieniędzy."
      : "Stripe simulation. No real money was charged.",
  };
}
