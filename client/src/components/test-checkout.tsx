import { useState, useEffect, useRef } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "./ui/button";
import { termsVersion } from "@shared/legal";
import { plans, rate, billingDate, type Plan } from "@shared/subscription";

type Message = { subject: string; html: string };
type Status = {
  state: string;
  plan?: Plan;
  end?: number;
  first?: number;
  stopped?: boolean;
  url?: string;
  invoice?: string;
  messages?: Message[];
};
function Messages({ items }: { items: Message[] }) {
  return (
    <>
      {items.map((m, i) => (
        <details key={m.subject + i} className="border-t pt-2">
          <summary className="cursor-pointer py-1 font-medium">
            {m.subject}
          </summary>
          <iframe
            title={m.subject}
            sandbox=""
            className="w-full h-96 border-0"
            srcDoc={m.html}
          />
        </details>
      ))}
    </>
  );
}
export function TestCheckout({ pl }: { pl: boolean }) {
  const t = (a: string, b: string) => (pl ? a : b);
  const [plan, setPlan] = useState<Plan>("month");
  const [data, setData] = useState<Status>({ state: "loading" });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const [accept, setAccept] = useState(false),
    [renew, setRenew] = useState(false),
    [confirm, setConfirm] = useState(false);
  const [examples, setExamples] = useState<Message[]>([]);
  const pending = useRef(false);
  async function run(action: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    try {
      const res: Status = await (
        await apiRequest("POST", "/api/checkout", {
          action,
          plan,
          first: data.first,
          terms: termsVersion,
          immediate: accept,
          renew,
        })
      ).json();
      if (action === "examples") {
        setExamples(res.messages ?? []);
        return;
      }
      setData(res);
      setConfirm(false);
      if (res.plan) setPlan(res.plan);
      if (action !== "status") {
        setAccept(false);
        setRenew(false);
      }
      if (res.state === "paid")
        void queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      if (action === "start" && res.url && window.self === window.top)
        location.assign(res.url);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    void run("status");
  }, []);
  const { state, first, end } = data;
  const period = rate(plan, pl);
  const date = (v: number) =>
    billingDate(v, pl) + t(" (czas polski)", " (Warsaw)");
  const labels: Record<string, string> = {
    loading: t("Sprawdzamy stan konta…", "Checking account…"),
    idle: t("Wybierz plan", "Choose your plan"),
    open: t("Płatność nie została zakończona.", "Checkout is incomplete."),
    scheduled: t(
      "Subskrypcja potwierdzona. Dziś 0 zł.",
      "Subscription confirmed. Nothing due today.",
    ),
    paid: t(
      "Płatność potwierdzona. Dostęp aktywny.",
      "Payment confirmed. Access active.",
    ),
    stopped: t("Odnowienie wyłączone.", "Auto-renewal off."),
    failed: t(
      "Płatność wymaga uwagi. Stripe może ponowić próbę.",
      "Payment needs attention. Stripe may retry.",
    ),
    pending: t(
      "Czekamy na potwierdzenie Stripe.",
      "Waiting for Stripe confirmation.",
    ),
    ended: t("Subskrypcja zakończona.", "Subscription ended."),
    changed: t(
      "Termin dostępu zmienił się. Sprawdź ponownie.",
      "Access has changed. Check again.",
    ),
    blocked: t(
      "Zakup jest niedostępny dla tego konta.",
      "Checkout unavailable for this account.",
    ),
    soon: t(
      "Do końca dostępu zostało mniej niż 35 minut. Wybierz plan po jego wygaśnięciu.",
      "Less than 35 minutes of access left. Choose a plan after expiry.",
    ),
    long: t(
      "Dostęp jest aktywny na ponad dwa lata.",
      "Access active for over two years.",
    ),
  };
  return (
    <div className="border rounded-xl p-4 space-y-4 text-sm min-w-0">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Stripe ·{" "}
        {t("Symulacja bez pobierania pieniędzy", "Sandbox • No real charges")}
      </p>
      <h3 role="status" className="font-semibold text-lg">
        {labels[state]}
      </h3>
      {error && (
        <p role="alert" className="text-destructive">
          {t(
            "Nie udało się potwierdzić stanu w Stripe. Odśwież przed ponowną próbą.",
            "Could not verify Stripe status. Refresh before retrying.",
          )}
        </p>
      )}
      {state === "idle" && (
        <>
          <fieldset className="grid gap-3 sm:grid-cols-2" disabled={busy}>
            {(["month", "year"] as const).map((p) => (
              <label
                key={p}
                className={
                  "cursor-pointer p-4 border rounded-xl " +
                  (plan === p
                    ? "border-primary bg-muted ring-1 ring-primary"
                    : "")
                }
              >
                <span className="flex gap-2 items-center font-semibold">
                  <input
                    type="radio"
                    name="interval"
                    checked={p === plan}
                    onChange={() => {
                      setPlan(p);
                      setAccept(false);
                      setRenew(false);
                      setExamples([]);
                    }}
                  />
                  {p === "year"
                    ? t("Roczny", "Yearly")
                    : t("Miesięczny", "Monthly")}
                </span>
                <strong className="block text-lg my-2">{rate(p, pl)}</strong>
                {p === "year"
                  ? t(
                      "57,50 zł/mies. · Oszczędzasz 258 zł rocznie",
                      "PLN 57.50/mo • Save PLN 258 per year",
                    )
                  : t("Bez rocznego zobowiązania", "No annual commitment")}
              </label>
            ))}
          </fieldset>
          <div className="rounded-lg bg-muted p-3 space-y-1">
            <strong>
              {t("Dzisiaj: ", "Today: ")}
              {first ? 0 : plans[plan]} PLN
            </strong>
            <p>
              {first
                ? t("Pierwsza opłata: ", "First payment: ") + date(first)
                : t(
                    "Pierwsza opłata przy zamówieniu.",
                    "First payment at checkout.",
                  )}
            </p>
            <p>
              {t("Następnie ", "Then ")}
              {period}.{" "}
              {t(
                "Wyłącz odnowienie tutaj przed kolejną płatnością.",
                "Turn renewal off here before your next payment.",
              )}
            </p>
          </div>
          <label className="flex items-start gap-2">
            <input
              className="mt-1"
              type="checkbox"
              checked={accept}
              onChange={(e) => setAccept(e.target.checked)}
            />
            <span>
              {t("Akceptuję ", "I accept the ")}
              <a
                className="underline"
                href={"/regulamin?lang=" + (pl ? "pl" : "en")}
                target="_blank"
                rel="noreferrer"
              >
                {t("regulamin", "terms")}
              </a>
              {t(
                " i proszę o rozpoczęcie usługi we wskazanym terminie, także przed upływem 14 dni.",
                " and request the service on the stated date, even within 14 days.",
              )}
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              className="mt-1"
              type="checkbox"
              checked={renew}
              onChange={(e) => setRenew(e.target.checked)}
            />
            {t(
              "Zgadzam się na automatyczne pobieranie opłat do rezygnacji: ",
              "I agree to recurring charges until cancellation: ",
            )}
            {period}.
          </label>
          <p className="text-xs">
            {t(
              "Użyj tylko danych testowych. Nie wysyłamy e-maili do klientów.",
              "Use test details only. No emails are delivered.",
            )}
          </p>
          <Button
            className="h-auto whitespace-normal"
            disabled={busy || !accept || !renew || error}
            onClick={() => run("start")}
          >
            {t("Testuj subskrypcję", "Test subscription")} · {period}
          </Button>
        </>
      )}
      {data.plan && <p className="font-semibold">{rate(data.plan, pl)}</p>}
      {end && state !== "failed" && (
        <p>
          {state === "stopped"
            ? t("Dostęp do: ", "Access until: ")
            : state === "scheduled"
              ? t("Pierwsza opłata: ", "First charge: ")
              : t("Koniec okresu: ", "Period ends: ")}
          {date(end)}
        </p>
      )}
      {state === "paid" && (
        <p>
          {t("Następna opłata na koniec okresu.", "Next charge at period end.")}
        </p>
      )}
      {data.url && (
        <div className="flex gap-2 flex-wrap">
          <Button asChild>
            <a
              target={window.top === window.self ? "_self" : "_blank"}
              rel="noreferrer"
              href={data.url}
            >
              {t("Kontynuuj w Stripe", "Continue in Stripe")}
            </a>
          </Button>
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => run("discard")}
          >
            {t("Zmień wybór", "Change selection")}
          </Button>
        </div>
      )}
      {data.invoice && (
        <a
          className="underline block"
          rel="noreferrer"
          target="_blank"
          href={data.invoice}
        >
          {t("Sprawdź płatność w Stripe", "Review payment in Stripe")}
        </a>
      )}
      {["scheduled", "paid", "failed", "pending"].includes(state) &&
        !data.stopped &&
        (confirm ? (
          <div className="space-y-2">
            <p>
              {t(
                "Zatrzymać kolejne odnowienia? Zachowasz opłacony dostęp.",
                "Stop renewing? You keep access already paid for.",
              )}
            </p>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => run("cancel")}
            >
              {t("Tak, wyłącz odnowienie", "Yes, stop renewal")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              {t("Wróć", "Go back")}
            </Button>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setConfirm(true)}>
            {t("Wyłącz odnowienie", "Turn off renewal")}
          </Button>
        ))}
      {(state !== "idle" || error) && (
        <Button variant="ghost" disabled={busy} onClick={() => run("status")}>
          {t("Odśwież status", "Refresh status")}
        </Button>
      )}
      {!!data.messages?.length && (
        <div className="space-y-2">
          <strong>
            {t("Wiadomości testowe • nie wysłano", "Test messages • not sent")}
          </strong>
          <Messages items={data.messages} />
        </div>
      )}
      <button
        className="block underline text-left"
        disabled={busy}
        onClick={() => (examples.length ? setExamples([]) : run("examples"))}
      >
        {t("Przykładowe e-maile", "Sample emails")} · {period}
      </button>
      {!!examples.length && <Messages items={examples} />}
    </div>
  );
}
