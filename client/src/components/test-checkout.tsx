import { useState, useEffect } from "react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "./ui/button";
import { termsVersion } from "@shared/legal";
import { annualPlan } from "@shared/subscription";

export function TestCheckout({ pl }: { pl: boolean }) {
  const params = new URLSearchParams(location.search);
  const [order, setOrder] = useState(params.get("order"));
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState(
    order ? "pending" : params.has("canceled") ? "canceled" : "",
  );
  useEffect(() => {
    if (!order) return;
    let active = true,
      timer: number,
      attempts = 0;
    async function check() {
      try {
        const data = await (
          await apiRequest("POST", "/api/checkout", { orderId: order })
        ).json();
        if (!active) return;
        if (data.state === "paid") {
          await queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
          if (active) setState("paid");
        } else if (data.state === "expired") setState("expired");
        else if (++attempts < 6) timer = window.setTimeout(check, 3000);
        else setState("unknown");
      } catch {
        if (active) setState("unknown");
      }
    }
    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [order, retry]);
  async function start() {
    setBusy(true);
    try {
      const data = await (
        await apiRequest("POST", "/api/checkout", { terms: termsVersion })
      ).json();
      if (data.url) {
        if (window.self !== window.top) setLink(data.url);
        else location.assign(data.url);
      } else if (data.order) {
        setOrder(data.order);
        setState("pending");
        setRetry((n) => n + 1);
      } else setState("expired");
    } catch {
      setState("error");
    } finally {
      setBusy(false);
    }
  }
  const [link, setLink] = useState("");
  const messages: Record<string, string> = {
    canceled: pl
      ? "Płatność przerwana. Możesz do niej wrócić."
      : "Checkout canceled. You can resume it.",
    paid: pl
      ? "Stripe potwierdził płatność testową. Dostęp przedłużony o rok."
      : "Test payment confirmed. Access extended by a year.",
    expired: pl
      ? "Sesja wygasła. Rozpocznij nową płatność."
      : "Session expired. Please restart checkout.",
    pending: pl
      ? "Sprawdzamy płatność w Stripe…"
      : "Checking payment with Stripe…",
    unknown: pl
      ? "Nie mamy potwierdzenia. Sprawdź ponownie przed kolejnym zakupem."
      : "Payment not confirmed. Check again before paying.",
    error: pl
      ? "Nie udało się otworzyć Stripe. Spróbuj ponownie za chwilę."
      : "Could not open Stripe. Try again shortly.",
  };
  return (
    <div className="rounded-xl border p-4 space-y-3 text-sm">
      <p className="font-semibold">
        {pl ? "Stripe • Płatność testowa" : "Stripe • Test checkout"}
      </p>
      <p>
        {pl
          ? "Nie pobieramy pieniędzy. Użyj tylko danych testowych. Pozostałe dni zachowasz."
          : "No money will be charged. Use test details only. You keep your remaining days."}
      </p>
      {state && (
        <p role="status" className="font-medium">
          {messages[state]}
        </p>
      )}
      {state === "unknown" ? (
        <Button
          onClick={() => {
            setState("pending");
            setRetry((n) => n + 1);
          }}
        >
          {pl ? "Sprawdź ponownie" : "Check again"}
        </Button>
      ) : state === "paid" || state === "pending" ? null : link ? (
        <Button asChild>
          <a href={link} target="_blank" rel="noopener noreferrer">
            {pl ? "Otwórz Stripe w nowej karcie" : "Open Stripe in a new tab"}
          </a>
        </Button>
      ) : (
        <>
          <label className="flex gap-2 items-start">
            <input
              type="checkbox"
              className="mt-1"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              {pl ? "Akceptuję " : "I accept the "}
              <a
                href="/regulamin"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                {pl ? "regulamin" : "terms"}
              </a>
              {pl
                ? " i proszę o aktywację po potwierdzeniu płatności."
                : " and request activation on payment confirmation."}
            </span>
          </label>
          <Button
            className="w-full"
            disabled={!confirmed || busy}
            onClick={start}
          >
            {busy
              ? "…"
              : pl
                ? `Testuj zakup • ${annualPlan.price} zł / rok`
                : `Test purchase • ${annualPlan.price} PLN / year`}
          </Button>
        </>
      )}
    </div>
  );
}
