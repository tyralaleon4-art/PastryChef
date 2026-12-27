import { useQuery } from "@tanstack/react-query";
export function TestQuarter({ pl }: { pl: boolean }) {
  const { data, isError } = useQuery<{
    total: number;
    limit: number | null;
    quarter: number;
    year: number;
  }>({ queryKey: ["/api/billing/quarter"], refetchInterval: 120000 });
  if (!data)
    return isError ? (
      <p>
        {pl
          ? "Nie udało się wczytać sumy testowej."
          : "Test total unavailable."}
      </p>
    ) : null;
  const amount = (v: number) =>
    new Intl.NumberFormat(pl ? "pl-PL" : "en-GB", {
      style: "currency",
      currency: "PLN",
    }).format(v / 100);
  const level = data.limit
    ? [95, 85, 70].find((n) => data.total >= (data.limit! * n) / 100)
    : null;
  return (
    <section className="border rounded-xl bg-card p-5 space-y-2">
      <h2 className="font-semibold">
        {pl
          ? "Stripe • Testowe wpływy z subskrypcji"
          : "Stripe • Test subscription payments"}{" "}
        · Q{data.quarter} {data.year}
      </h2>
      <p className="text-xl font-bold">
        {amount(data.total)}
        {data.limit ? ` / ${amount(data.limit)}` : ""}
      </p>
      {level && (
        <p role="alert" className="text-destructive">
          {pl ? "Osiągnięty próg porównawczy: " : "Threshold reached: "}
          {level}%
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {pl
          ? "Symulacja: opłacone, zsynchronizowane faktury Stripe przed zwrotami. Limit działalności nierejestrowanej dotyczy całego przychodu należnego, nie tylko wpłat. To nie jest ewidencja podatkowa."
          : "Simulation: synced paid Stripe invoices before refunds. The Polish unregistered activity limit covers all amounts due, not just payments. Not a tax ledger."}
      </p>
    </section>
  );
}
