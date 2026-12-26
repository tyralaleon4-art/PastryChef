import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/i18n";
import { apiRequest } from "@/lib/queryClient";
import { kinds, caps, type Usage, type Caps } from "@shared/ai-usage";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { useToast } from "@/hooks/use-toast";
import type { User } from "@/hooks/use-auth";
import { Sparkles } from "lucide-react";

export function AdminAI({ users }: { users: User[] }) {
  const pl = useI18n().language === "pl";
  const [id, choose] = useState("");
  const selected = users.find((u) => u.id === id);
  return (
    <Card className="p-4 sm:p-6 space-y-4">
      <label className="block font-semibold">
        {pl ? "Limity i koszty AI" : "AI limits and costs"}
        <select
          className="mt-3 w-full h-11 px-3 rounded-lg border bg-background font-normal"
          value={selected?.id ?? ""}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">{pl ? "Wybierz konto" : "Select account"}</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.username}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <AiUsage
          key={id + selected.subscriptionStatus + selected.role}
          accountId={id}
          admin
        />
      )}
    </Card>
  );
}
export function AiUsage({
  accountId,
  admin = false,
}: {
  accountId: string;
  admin?: boolean;
}) {
  const pl = useI18n().language === "pl";
  const { toast } = useToast();
  const queries = useQueryClient();
  const url = admin ? `/api/admin/ai-usage/${accountId}` : "/api/ai/usage";
  const queryKey = [url, accountId];
  const {
    data: d,
    isError,
    refetch,
  } = useQuery<Usage>({
    queryKey,
    queryFn: async () => (await apiRequest("GET", url)).json(),
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: 30000,
    retry: false,
  });
  const [override, setOverride] = useState<Partial<Record<keyof Caps, string>>>(
    {},
  );
  const change = useMutation({
    mutationFn: async (limits: Caps | null) =>
      (await apiRequest("PUT", url, { plan: d!.plan, limits })).json(),
    onSuccess: (updated) => {
      queries.setQueryData(queryKey, updated);
      queries.invalidateQueries({ queryKey: ["/api/ai/usage"] });
      setOverride({});
      toast({ title: pl ? "Zapisano limity AI" : "AI limits saved" });
    },
    onError: () => {
      refetch();
      toast({
        title: pl
          ? "Nie zapisano limitów. Sprawdź plan konta."
          : "Could not save limits. Check account plan.",
        variant: "destructive",
      });
    },
  });
  const labels = pl
    ? {
        recipe: "Receptury ze zdjęć",
        invoice: "Faktury",
        chat: "Wiadomości",
        ingredient: "Uzupełnienia składników",
      }
    : {
        recipe: "Recipe photos",
        invoice: "Invoices",
        chat: "Messages",
        ingredient: "Ingredient fills",
      };
  if (isError || !d)
    return (
      <p role="status">
        {isError ? (
          <Button variant="outline" onClick={() => refetch()}>
            {pl ? "Nie wczytano limitów. Ponów" : "Limits unavailable. Retry"}
          </Button>
        ) : pl ? (
          "Wczytuję limity…"
        ) : (
          "Loading limits…"
        )}
      </p>
    );
  const values = caps.safeParse(
    Object.fromEntries(
      kinds.map((k) => [
        k,
        override[k] === undefined
          ? d.limits[k]
          : /^\d+$/.test(override[k]!)
            ? Number(override[k])
            : null,
      ]),
    ),
  );
  const date = d.renew?.split("-").reverse().join(".");
  const content = (
    <div className="space-y-4 text-sm">
      <div>
        <h3 className="font-semibold text-base flex gap-2 items-center">
          <Sparkles size={17} />
          {pl ? "Wykorzystanie AI" : "AI usage"}
        </h3>
        <p className="text-muted-foreground mt-1">
          {date
            ? pl
              ? `Odnowienie: ${date}, 00:00 (Warszawa)`
              : `Renews ${date}, 00:00 (Warsaw)`
            : pl
              ? "Jedna pula na cały okres próbny. Bez odnowienia."
              : "One quota for the full trial. No renewal."}
          {d.trialEnd && (
            <span className="block">
              {pl ? "Koniec próby: " : "Trial ends: "}
              {new Date(d.trialEnd).toLocaleDateString(pl ? "pl-PL" : "en-GB", {
                timeZone: "Europe/Warsaw",
              })}
            </span>
          )}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {kinds.map((k) => (
          <div key={k} className="space-y-2">
            <div className="flex justify-between items-center gap-2">
              <span>{labels[k]}</span>
              <b className="tabular-nums whitespace-nowrap">
                {d.used[k]} / {d.limits[k]}
              </b>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary rounded-full"
                style={{
                  width: `${Math.min(100, (d.used[k] * 100) / (d.limits[k] || 1))}%`,
                }}
              />
            </div>
            {d.pending[k] > 0 && (
              <span>
                {pl ? "W toku" : "Pending"}: {d.pending[k]}
              </span>
            )}
            {d.used[k] >= d.limits[k] && (
              <p className="font-medium text-destructive">
                {pl ? "Limit wyczerpany" : "Limit reached"}
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {pl
          ? "W serii każdy uzupełniony składnik liczy się osobno. Nieudane odczyty nie zużywają puli. Dodatkowo obowiązuje 30 żądań na godzinę."
          : "Batch fills count each completed ingredient separately. Failed reads do not use quota. A separate 30 requests/hour limit applies."}
      </p>
      {admin && (
        <>
          <div className="bg-muted rounded-lg p-3 space-y-1">
            <strong>
              {pl ? "Szacowany koszt AI" : "Estimated AI cost"}:{" "}
              {d.usd == null
                ? pl
                  ? "Brak pełnej wyceny"
                  : "Full estimate unavailable"
                : `${d.usd.toFixed(7)} USD`}
            </strong>
            {d.usd == null && !!d.knownUsd && (
              <p>
                {pl ? "Wyceniona część" : "Priced subtotal"}:{" "}
                {d.knownUsd.toFixed(7)} USD
              </p>
            )}
            <p>
              {pl ? "Zgłoszone tokeny" : "Reported tokens"}: {d.tokens} ·{" "}
              {pl ? "Bez wyceny" : "Unpriced"}: {d.unpriced}
            </p>
            <p className="text-xs">
              {pl
                ? "Według standardowych stawek OpenAI, z uwzględnieniem nieudanych prób. To nie jest rachunek."
                : "Based on OpenAI standard rates, including failed attempts. Not an invoice."}
            </p>
          </div>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (values.success) change.mutate(values.data);
            }}
          >
            <h4 className="font-semibold">
              {pl ? "Limity konta" : "Account limits"} ·{" "}
              {d.plan === "trial"
                ? pl
                  ? "Próba"
                  : "Trial"
                : pl
                  ? "Miesięczne (także administratorzy)"
                  : "Monthly (including admins)"}
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              {kinds.map((k) => (
                <label key={k}>
                  {labels[k]}
                  <Input
                    className="mt-1 h-11 text-base"
                    inputMode="numeric"
                    value={override[k] ?? d.limits[k]}
                    onChange={(e) =>
                      setOverride({ ...override, [k]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {pl
                ? "0–100 000. Zmiana dotyczy tylko bieżącego planu i nie zeruje użycia."
                : "0–100,000. Changes apply to this plan only and do not reset usage."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={
                  !values.success ||
                  change.isPending ||
                  !Object.keys(override).length
                }
              >
                {pl ? "Zapisz limity" : "Save limits"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={change.isPending || !d.custom}
                onClick={() => change.mutate(null)}
              >
                {pl ? "Przywróć domyślne" : "Restore defaults"}
              </Button>
            </div>
          </form>
        </>
      )}
    </div>
  );
  return admin ? content : <Card className="p-4 sm:p-6">{content}</Card>;
}
