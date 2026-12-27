import { isPiece, priceUnit } from "@shared/recipeMetrics";
import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  calculateLine,
  invoiceSave,
  type Invoice,
  type Basis,
} from "@shared/invoice";
import { normalizeIngredientText as key } from "@shared/ingredient-similarity";
import type { Ingredient } from "@shared/schema";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Props = {
  pl: boolean;
  draft: Invoice;
  catalog: Ingredient[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  saved: (ids: string[]) => void;
};
const select =
  "block h-11 rounded-md border w-full min-w-0 bg-background px-2 text-base";
export function InvoiceReview({
  pl,
  draft,
  catalog: live,
  saving,
  setSaving,
  saved,
}: Props) {
  const [catalog, setCatalog] = useState(live);
  const [owner] = useState(useAuth().user?.id);
  const client = useQueryClient();
  const [requestId] = useState(() => crypto.randomUUID());
  const [basis, setBasis] = useState<Basis>("net");
  const [confirmed, confirm] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState(() =>
    draft.lines.map((line) => {
      const matches = catalog.filter((i) => key(i.name) === key(line.name));
      return {
        line,
        choice: matches.length === 1 ? matches[0].id : "",
        selected: false,
      };
    }),
  );
  const tr = (a: string, b: string) => (pl ? a : b);
  const fields = [
    ["quantity", "Liczba opakowań¹", "Billed quantity¹"],
    ["size", "W opakowaniu", "Per unit"],
    ["unitNet", "Netto/szt. przed rabatem", "Net/unit before discount"],
    ["discount", "Rabat %", "Discount %"],
    ["net", "Razem netto", "Net total"],
    ["vat", "VAT %", "VAT %"],
    ["gross", "Razem brutto", "Gross total"],
  ] as const;
  const checks = rows.map(({ line, choice, selected }) => {
    const item = catalog.find((c) => c.id === choice);
    const calc = calculateLine(line, basis);
    const duplicate =
      choice === "new" && catalog.some((c) => key(c.name) === key(line.name));
    const target = item?.id ?? "new:" + key(line.name);
    const oldPrice = item ? Number(item.costPerUnit) : null;
    return {
      selected,
      calc,
      duplicate,
      target,
      wrongBasis: !!item && isPiece(item) !== (line.unit === "pcs"),
      unitLabel: priceUnit({ unit: line.unit === "pcs" ? "szt" : "kg" }, pl),
      valid:
        calc.valid &&
        (!item || isPiece(item) === (line.unit === "pcs")) &&
        !duplicate &&
        (!!item || (choice === "new" && !!key(line.name))),
      data: {
        line,
        id: item?.id ?? null,
        name: item?.name ?? line.name,
        oldPrice,
      },
    };
  });
  const chosen = checks.filter((c) => c.selected);
  const repeated = new Set(chosen.map((c) => c.target)).size !== chosen.length;
  const payload = invoiceSave.safeParse({
    confirmed: true,
    owner,
    requestId,
    basis,
    rows: chosen.map((c) => c.data),
  });
  const ready = !repeated && payload.success && chosen.every((c) => c.valid);
  const update = (i: number, change: Partial<(typeof rows)[number]>) => {
    confirm(false);
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...change } : r)));
  };
  async function save() {
    if (!confirmed || !ready || saving || !payload.success) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/ingredients/import-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload.data),
      });
      if (res.status === 409) {
        confirm(false);
        setError(
          tr(
            "Nie zapisano. Baza lub zgłoszenie zmieniły się. Sprawdź aktualne ceny i dopasowania.",
            "Not saved. Catalog or submission changed. Review current prices and matches.",
          ),
        );
        await client.invalidateQueries({ queryKey: ["/api/ingredients"] });
        const latest = client.getQueryData<Ingredient[]>(["/api/ingredients"]);
        if (latest) setCatalog(latest);
        return;
      }
      if (!res.ok || (await res.json()).saved !== chosen.length) throw Error();
      await Promise.all(
        [
          "/api/ingredients",
          "/api/ingredients/similar",
          "/api/recipes",
          "/api/stats",
          "/api/production-plans",
        ].map((url) =>
          client.invalidateQueries({
            predicate: (q) => String(q.queryKey[0]).startsWith(url),
          }),
        ),
      );
      saved(chosen.flatMap((c) => (c.data.id ? [c.data.id] : [])));
    } catch {
      setError(
        tr(
          "Brak potwierdzenia zapisu. Ponów bez zmiany pozycji.",
          "Save not confirmed. Retry without editing.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }
  const heading = useRef<HTMLHeadingElement>(null);
  function turnPage(next: number) {
    setPage(next);
    heading.current?.scrollIntoView({ block: "start" });
  }
  const start = page * 4;
  return (
    <fieldset className="min-w-0 space-y-4 text-sm" disabled={saving}>
      <h3 ref={heading} className="font-semibold text-lg">
        {tr("Sprawdź pozycje", "Review items")} ({rows.length})
      </h3>
      <div className="flex gap-2">
        {(["net", "gross"] as const).map((b) => (
          <Button
            key={b}
            className="flex-1 h-11"
            aria-pressed={basis === b}
            variant={basis === b ? "default" : "outline"}
            onClick={() => {
              confirm(false);
              setBasis(b);
            }}
          >
            {b === "net"
              ? tr("Ceny netto", "Net prices")
              : tr("Ceny brutto", "Gross prices")}
          </Button>
        ))}
      </div>
      <p>
        {tr(
          "¹ Ilość z faktury × zawartość jednej jednostki. Dla zakupu na kg wpisz 1 kg. Sumy po rabacie mają pierwszeństwo. Ceny w PLN.",
          "¹ Billed quantity × contents of one unit. For goods sold by kg enter 1 kg. Totals after discount take priority. All prices in PLN.",
        )}
      </p>
      {rows
        .slice(start, start + 4)
        .map(({ line, selected, choice }, offset) => {
          const i = start + offset;
          const { calc, duplicate, data } = checks[i];
          const edit = (changes: Partial<typeof line>) =>
            update(i, { line: { ...line, ...changes } });
          const delta = calc.price - (data.oldPrice ?? 0);
          return (
            <section
              key={i}
              className={`space-y-3 border p-3 rounded-xl ${selected ? "border-secondary bg-muted/30" : ""}`}
            >
              <label className="flex items-center gap-3 font-semibold min-h-10">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  checked={selected}
                  onChange={(e) => update(i, { selected: e.target.checked })}
                />
                <span className="break-words min-w-0">
                  {i + 1}. {draft.lines[i].name} ·{" "}
                  {selected ? tr("Wybrano", "Selected") : tr("Pomiń", "Skip")}
                </span>
              </label>
              {(line.nonFood || line.uncertain) && (
                <p className="text-amber-900 font-semibold">
                  {line.nonFood
                    ? tr(
                        "Pozycja niespożywcza — sprawdź.",
                        "Non-food item — check.",
                      )
                    : tr(
                        "Niepewny odczyt — sprawdź ze zdjęciem.",
                        "Uncertain — compare with photo.",
                      )}
                </p>
              )}
              <label className="block">
                {tr("Składnik w bazie", "Catalog ingredient")}
                <select
                  className={select}
                  value={choice}
                  onChange={(e) => update(i, { choice: e.target.value })}
                >
                  <option value="">{tr("Wybierz…", "Choose…")}</option>
                  <option value="new">
                    {tr("+ Nowy składnik", "+ New ingredient")}
                  </option>
                  {catalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.supplier} · {Number(c.costPerUnit)} {priceUnit(c, pl)}
                    </option>
                  ))}
                </select>
              </label>
              {choice === "new" && (
                <label className="block">
                  {tr("Nowa nazwa", "New name")}
                  <Input
                    className="text-base"
                    value={line.name}
                    maxLength={200}
                    onChange={(e) => edit({ name: e.target.value })}
                  />
                </label>
              )}
              {duplicate && (
                <p role="alert">
                  {tr(
                    "Już jest w bazie. Wybierz z listy.",
                    "Already in catalog. Select from list.",
                  )}
                </p>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                {fields.map(([k, p, e]) => (
                  <label key={k} className="text-xs">
                    {tr(p, e)}
                    <Input
                      className="text-base h-11"
                      inputMode="decimal"
                      value={line[k]}
                      maxLength={32}
                      placeholder="—"
                      onChange={(ev) => edit({ [k]: ev.target.value })}
                    />
                  </label>
                ))}
                <label className="text-xs">
                  {tr("Jednostka", "Unit")}
                  <select
                    className={select}
                    value={line.unit}
                    onChange={(e) =>
                      edit({ unit: e.target.value as typeof line.unit })
                    }
                  >
                    {["", "g", "kg", "pcs", "ml", "l"].map((u) => (
                      <option value={u} key={u}>
                        {u === "pcs" && pl ? "szt." : u || "—"}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {checks[i]?.wrongBasis && (
                <p role="alert" className="text-amber-900">
                  {tr(
                    "Ten składnik ma inną podstawę ceny (sztuka albo kg). Zmień jednostkę lub wybór.",
                    "This ingredient is priced differently (piece or kg). Change the unit or selection.",
                  )}
                </p>
              )}
              {!calc.valid ? (
                <p className="text-amber-900">
                  {!line.unit
                    ? tr(
                        "Wybierz jednostkę i podaj zawartość jednej pozycji.",
                        "Choose a unit and enter the contents of one billed item.",
                      )
                    : calc.mismatch
                      ? tr(
                          "Kwoty są niespójne. Sprawdź rabat, VAT i sumy.",
                          "Amounts disagree. Check totals, VAT and discount.",
                        )
                      : tr(
                          "Sprawdź ilość, masę, cenę i VAT.",
                          "Check quantity, mass, price and VAT.",
                        )}
                </p>
              ) : (
                <div className="bg-muted p-3 rounded-lg tabular-nums">
                  <p>
                    {Number(calc.kg.toFixed(6))} {line.unit === "pcs" ? tr("szt.", "pcs") : "kg"} · {calc.net.toFixed(2)}{" "}
                    {tr("netto", "net")} / {calc.gross.toFixed(2)}{" "}
                    {tr("brutto", "gross")}
                  </p>
                  <strong>
                    {data.oldPrice !== null && `${data.oldPrice} → `}
                    {calc.price} {priceUnit({ unit: line.unit === "pcs" ? "szt" : "kg" }, pl)}{" "}
                    {data.oldPrice !== null &&
                      `(${delta > 0 ? "+" : ""}${Number(delta.toFixed(4))})`}
                  </strong>
                </div>
              )}
            </section>
          );
        })}
      {rows.length > 4 && (
        <div className="flex justify-between items-center">
          <Button
            variant="outline"
            disabled={!page}
            onClick={() => turnPage(page - 1)}
          >
            ← {tr("Wstecz", "Back")}
          </Button>
          {page + 1}/{Math.ceil(rows.length / 4)}
          <Button
            variant="outline"
            disabled={start + 4 >= rows.length}
            onClick={() => turnPage(page + 1)}
          >
            {tr("Dalej", "Next")} →
          </Button>
        </div>
      )}
      {chosen.length > 0 && (
        <ul className="border-t py-2 space-y-1">
          {chosen.map((c, i) => (
            <li key={i} className="break-words">
              {c.data.name || "—"} ·{" "}
              {c.valid
                ? `${c.calc.price} ${c.unitLabel}`
                : tr("Sprawdź pozycję", "Check item")}
            </li>
          ))}
        </ul>
      )}
      {repeated ? (
        <p role="alert">
          {tr(
            "Wybierz tylko jeden wiersz dla każdego składnika.",
            "Select just one row per ingredient.",
          )}
        </p>
      ) : (
        !ready && (
          <p>
            {tr(
              "Zaznacz i dopasuj poprawne pozycje.",
              "Select and match valid lines.",
            )}
          </p>
        )
      )}
      <label className="flex gap-3">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          disabled={!ready}
          checked={confirmed}
          onChange={(e) => confirm(e.target.checked)}
        />
        {tr(
          "Sprawdziłem ilości i ceny. Zatwierdzam wyłącznie zaznaczone zmiany.",
          "I checked amounts and prices and approve only selected changes.",
        )}
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button
        className="w-full h-11"
        disabled={!ready || !confirmed}
        onClick={save}
      >
        {saving ? "…" : tr("Zapisz wybrane", "Save selected")} ({chosen.length})
      </Button>
    </fieldset>
  );
}
