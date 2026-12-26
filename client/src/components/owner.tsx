import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useI18n } from "@/i18n";
import type { User } from "@/hooks/use-auth";
import {
  filters,
  indicators,
  matches,
  zone,
  type Filter,
  type Access,
  type Change,
} from "@shared/owner";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "./ui/dialog";
const labels = {
  pl: {
    all: "Wszystkie",
    trial: "Próby",
    active: "Aktywne terminowe",
    vip: "VIP",
    unlimited: "Bezterminowe",
    paid: "Płatne",
    soon: "Wygasają do 7 dni",
    new: "Nowe konta · 7 dni",
    expired: "Wygasłe",
    canceled: "Anulowane",
    admin: "Administratorzy",
  },
  en: {
    all: "All",
    trial: "Trials",
    active: "Active fixed term",
    vip: "VIP",
    unlimited: "No expiry",
    paid: "Paid",
    soon: "Expiring in 7 days",
    new: "New accounts · 7 days",
    expired: "Expired",
    canceled: "Canceled",
    admin: "Admins",
  },
};
export function OwnerStats({
  users,
  select,
}: {
  users: User[];
  select: (f: Filter) => void;
}) {
  const { language } = useI18n();
  const pl = language === "pl";
  const { tracked, converted, annual } = indicators(users);
  return (
    <section className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2">
        {(["trial", "active", "vip", "unlimited", "soon", "new"] as const).map(
          (f) => (
            <button
              key={f}
              className="text-left rounded-xl border bg-card p-3 hover:bg-muted"
              onClick={() => select(f)}
            >
              <span className="block font-bold text-2xl">
                {users.filter((u) => matches(u, f)).length}
              </span>
              <span className="text-sm text-muted-foreground">
                {labels[language][f]}
              </span>
            </button>
          ),
        )}
      </div>
      <Card className="p-4 text-sm space-y-2">
        <p>
          {pl ? "Próby → oznaczone jako płatne" : "Trials → marked paid"}:{" "}
          <b>
            {tracked
              ? `${converted}/${tracked} (${((converted / tracked) * 100).toFixed(1)}%)`
              : "—"}
          </b>
        </p>
        <p className="text-muted-foreground">
          {pl
            ? "Dane częściowe: tylko zachowane konta klientów zarejestrowane od rozpoczęcia pomiaru, również trwające próby. VIP ma osobną kategorię."
            : "Partial data: only retained customer signups since tracking began, including ongoing trials. VIP is counted separately."}
        </p>
        <p>
          {annual === null
            ? pl
              ? "Wycena roczna niedostępna do potwierdzenia ceny i VAT."
              : "Annual estimate unavailable until price and VAT are confirmed."
            : `${pl ? "Szacunkowa wartość roczna płatnych kont terminowych (nie przychód)" : "Estimated annual value of paid fixed-term accounts (not revenue)"}: ${annual} PLN`}
        </p>
      </Card>
    </section>
  );
}
export function ClientFilters({
  filter,
  select,
  search,
  setSearch,
}: {
  filter: Filter;
  select: (v: Filter) => void;
  search: string;
  setSearch: (s: string) => void;
}) {
  const { language } = useI18n();
  const pl = language === "pl";
  const hint = pl ? "Login, nazwa lub e-mail" : "Username, name or email";
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input
        aria-label={hint}
        className="h-11 text-base"
        type="search"
        value={search}
        placeholder={hint}
        onChange={(e) => setSearch(e.target.value)}
      />
      <select
        aria-label="Status"
        className="h-11 px-3 bg-background border rounded-md"
        value={filter}
        onChange={(e) => select(e.target.value as Filter)}
      >
        {filters.map((f) => (
          <option value={f} key={f}>
            {labels[language][f]}
          </option>
        ))}
      </select>
    </div>
  );
}
export function LoginDates({ u }: { u: User }) {
  const pl = useI18n().language === "pl";
  const fmt = (v?: string | null) =>
    v
      ? new Date(v).toLocaleString(pl ? "pl-PL" : "en-GB", {
          timeZone: zone,
          dateStyle: "short",
          timeStyle: "short",
        })
      : pl
        ? "brak danych"
        : "unknown";
  return (
    <div className="text-xs text-muted-foreground mt-2 break-words">
      <p>{u.email}</p>
      <p>
        {pl ? "Utworzono" : "Created"}: {fmt(u.createdAt)}
      </p>
      <p>
        {pl ? "Ostatnie logowanie" : "Last sign-in"}: {fmt(u.lastLoginAt)}
      </p>
    </div>
  );
}
export function History({ u, users }: { u: User; users: User[] }) {
  const { language } = useI18n();
  const pl = language === "pl";
  const [open, setOpen] = useState(false);
  const { data, isError } = useQuery<Change[]>({
    queryKey: ["/api/admin/access-history", u.id],
    enabled: open,
    staleTime: 0,
  });
  const describe = (a: Access) =>
    [
      a.role === "admin"
        ? labels[language].admin
        : {
            trial: pl ? "Próba" : "Trial",
            active: pl ? "Aktywny" : "Active",
            expired: pl ? "Wygasły" : "Expired",
            canceled: pl ? "Anulowany" : "Canceled",
          }[a.subscriptionStatus],
      a.accessKind === "vip"
        ? "VIP"
        : a.accessKind === "paid"
          ? labels[language].paid
          : null,
      a.subscriptionExpiresAt
        ? new Date(a.subscriptionExpiresAt).toLocaleString(
            pl ? "pl-PL" : "en-GB",
            { timeZone: zone },
          )
        : labels[language].unlimited,
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {pl ? "Historia" : "History"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle className="break-all">
          {pl ? "Historia dostępu" : "Access history"} · {u.username}
        </DialogTitle>
        <p className="text-xs text-muted-foreground">
          {pl
            ? "Zmiany administratorów od rozpoczęcia pomiaru. Czas warszawski."
            : "Admin changes since tracking began. Warsaw time."}
        </p>
        {isError
          ? pl
            ? "Nie udało się wczytać historii"
            : "History unavailable"
          : !data
            ? "…"
            : !data.length
              ? pl
                ? "Brak zmian"
                : "No changes"
              : data.map((c) => (
                  <article
                    key={c.id}
                    className="border-t pt-3 text-sm break-words"
                  >
                    <b>
                      {new Date(c.createdAt).toLocaleString(
                        pl ? "pl-PL" : "en-GB",
                        { timeZone: zone },
                      )}{" "}
                      ·{" "}
                      {users.find((x) => x.id === c.actor)?.username ?? c.actor}
                    </b>
                    <p>
                      {c.before
                        ? describe(c.before)
                        : pl
                          ? "Nowe konto"
                          : "New account"}{" "}
                      →{" "}
                      {c.after
                        ? describe(c.after)
                        : pl
                          ? "Usunięto"
                          : "Deleted"}
                    </p>
                  </article>
                ))}
      </DialogContent>
    </Dialog>
  );
}
