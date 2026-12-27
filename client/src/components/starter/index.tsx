import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gift as GiftIcon, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useI18n } from "@/i18n";
import type { StarterDashboard } from "@shared/starter";
import { Items } from "./items";
import { Gifts, Distribution } from "./gifts";
export type Props = {
  data: StarterDashboard;
  t: (p: string, e: string) => string;
  send: (payload: Record<string, unknown>) => Promise<any>;
};
export const field =
  "w-full min-w-0 h-10 border rounded-md bg-background px-3 text-base";
const path = "/api/admin/starter";
export default function Starter() {
  const { language } = useI18n();
  const t = (p: string, e: string) => (language === "pl" ? p : e);
  const [open, toggle] = useState(false),
    [tab, setTab] = useState(0),
    [error, fail] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const { data, refetch, isError } = useQuery<StarterDashboard>({
    queryKey: [path],
    enabled: open,
    staleTime: 0,
  });
  async function send(payload: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    fail("");
    setMessage("");
    try {
      const result = await (
        await apiRequest("POST", path, { ...payload, version: data?.version })
      ).json();
      if (result.saved) {
        await refetch();
        setMessage(
          t(
            "Zapisano w bazie startowej. Istniejące kopie nie zmieniły się.",
            "Starter set saved. Existing copies unchanged.",
          ),
        );
      }
      if (result.rows && !result.stamp) {
        await queryClient.invalidateQueries({
          predicate: (q) =>
            [
              "/api/admin/users",
              "/api/ingredients",
              "/api/ingredient-categories",
              "/api/recipes",
              "/api/categories",
              "/api/stats",
            ].includes(String(q.queryKey[0])),
        });
      }
      return result;
    } catch (e) {
      const msg = String(e);
      fail(
        msg.includes("stale")
          ? t(
              "Dane się zmieniły. Odśwież panel i powtórz podgląd.",
              "Data changed. Reload and preview again.",
            )
          : msg.includes("duplicate")
            ? t("Taka pozycja już istnieje.", "This entry already exists.")
            : msg.includes("empty")
              ? t("Brak kont klientów.", "No client accounts.")
              : msg.includes("source")
                ? t(
                    "Nie można skopiować przepisu. Sprawdź składniki i półprodukty.",
                    "Cannot copy this recipe. Check ingredients and components.",
                  )
                : t(
                    "Nie udało się zapisać. Sprawdź dane lub odśwież panel.",
                    "Could not save. Check details or refresh.",
                  ),
      );
    } finally {
      setBusy(false);
    }
  }
  const Panel = [Items, Gifts, Distribution][tab];
  return (
    <section
      className="bg-card rounded-xl border min-w-0 text-sm"
      id="starter-kit"
    >
      <button
        type="button"
        className="w-full flex gap-3 items-center text-left p-5"
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        <span className="rounded-xl bg-muted p-3">
          <GiftIcon size={22} />
        </span>
        <span className="flex-1">
          <strong className="block text-lg">
            {t("Baza startowa", "Starter kit")}
          </strong>
          <span className="text-muted-foreground">
            {t(
              "Składniki i darmowe receptury dla klientów",
              "Ingredients and free recipes for clients",
            )}
          </span>
        </span>
        <ChevronDown className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <div className="px-4 sm:px-5 pb-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              t("Składniki", "Ingredients"),
              t("Darmowe receptury", "Free recipes"),
              t("Uzupełnij konta", "Distribute"),
            ].map((label, i) => (
              <Button
                key={label}
                disabled={busy}
                variant={tab === i ? "default" : "outline"}
                aria-pressed={tab === i}
                onClick={() => {
                  setTab(i);
                  fail("");
                  setMessage("");
                }}
              >
                {label}
              </Button>
            ))}
          </div>
          {isError && (
            <p role="alert">{t("Błąd wczytywania", "Loading failed")}</p>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}{" "}
              <button
                className="underline"
                onClick={() => {
                  fail("");
                  void refetch();
                }}
              >
                {t("Odśwież", "Refresh")}
              </button>
            </p>
          )}
          {message && (
            <p role="status" className="text-muted-foreground">
              {message}
            </p>
          )}
          {data ? (
            <fieldset className="min-w-0 space-y-3" disabled={busy}>
              <Panel key={data.version} data={data} t={t} send={send} />
            </fieldset>
          ) : (
            !isError && t("Wczytuję…", "Loading…")
          )}
        </div>
      )}
    </section>
  );
}
