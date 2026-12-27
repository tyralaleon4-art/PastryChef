import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { normalizeIngredientText as key } from "@shared/ingredient-similarity";
import { photoSave, photoUnits, type PhotoRead } from "@shared/photo-recipe";
import { ingredientCost, isPiece, priceUnit } from "@shared/recipeMetrics";
import type { Ingredient } from "@shared/schema";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";

const selectStyle =
  "h-11 w-full min-w-0 rounded-md border bg-white px-2 text-base";
const decimal = (value: string) => value.trim().replace(",", ".");
const blank = {
  name: "",
  choice: "",
  price: "",
  quantity: "",
  unit: "",
  uncertain: false,
  source: "",
};
type Row = typeof blank;
type Props = {
  pl: boolean;
  draft: PhotoRead;
  catalog: Ingredient[];
  saving: boolean;
  setSaving: (v: boolean) => void;
  saved: () => void;
};

export function PhotoReview({
  pl,
  draft,
  catalog,
  saving,
  setSaving,
  saved,
}: Props) {
  const query = useQueryClient();
  const [name, setName] = useState(draft.name);
  const [steps, setSteps] = useState(draft.instructions.join("\n"));
  const [confirmed, confirm] = useState(false);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Row[]>(() =>
    draft.ingredients.map((line) => {
      const matches = catalog.filter((i) => key(i.name) === key(line.name));
      return {
        ...line,
        choice: matches.length === 1 ? matches[0].id : "",
        price: "",
        quantity: line.quantity?.toString() || "",
        unit: line.unit || "",
        uncertain: line.uncertain || !line.unit || !line.quantity,
      };
    }),
  );
  function update(index: number, changes: Partial<Row>) {
    setRows(rows.map((r, i) => (index === i ? { ...r, ...changes } : r)));
  }
  const lines = rows.map((r) => {
    const item = catalog.find((i) => i.id === r.choice);
    const price = decimal(r.price);
    const amount = decimal(r.quantity);
    const cost = Number(item?.costPerUnit || price);
    const duplicate =
      r.choice === "new" && catalog.some((i) => key(i.name) === key(r.name));
    const valid = !!item || (r.choice === "new" && !!key(r.name) && !duplicate);
    return {
      estimatedPiece: r.unit === "pcs" && !item?.weightPerPieceG && !isPiece(item),
      estimatedDensity: false,
      duplicate,
      valid,
      cost,
      total: ingredientCost(Number(amount), r.unit, item ?? { costPerUnit: String(cost || 0) }),
      data: {
        ingredientId: item?.id ?? null,
        name: item?.name ?? r.name,
        quantity: amount,
        unit: r.unit,
        price: item ? undefined : price || undefined,
      },
    };
  });
  const input = photoSave.safeParse({
    name,
    confirmed: true,
    instructions: steps
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean),
    ingredients: lines.map((l) => l.data),
  });
  const ready = input.success && lines.every((l) => l.valid);
  const missing = lines.some((l) => !l.cost);
  async function save() {
    if (!input.success || !ready || !confirmed || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/recipes/import-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      if (response.status === 409) {
        const { conflict } = await response.json();
        if (conflict === "recipe")
          setError(
            pl
              ? "Taki przepis już istnieje. Zmień nazwę."
              : "Recipe already exists. Change the name.",
          );
        else {
          void query.invalidateQueries({ queryKey: ["/api/ingredients"] });
          setError(
            pl
              ? "Sprawdź dopasowania i ceny powtarzających się składników."
              : "Check matches and prices for repeated ingredients.",
          );
        }
        confirm(false);
        return;
      }
      if (response.status !== 201) throw new Error();
      saved();
    } catch {
      setError(
        pl
          ? "Nie potwierdzono zapisu. Sprawdź połączenie i spróbuj ponownie."
          : "Save not confirmed. Check your connection and retry.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <fieldset disabled={saving} className="min-w-0 space-y-4 text-sm">
      <div className="space-y-4" onChangeCapture={() => confirm(false)}>
        <label className="block font-semibold">
          {pl ? "Nazwa przepisu" : "Recipe name"}
          <Input
            value={name}
            maxLength={200}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <h3 className="font-bold">
          {pl ? "Połącz składniki z bazą" : "Match your ingredients"}
        </h3>
        {rows.map((row, i) => (
          <section
            key={i}
            className="rounded-xl border bg-muted/40 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <strong className="break-words min-w-0">
                {i + 1}. {row.source || row.name}
              </strong>
              <Button
                variant="ghost"
                size="icon"
                aria-label={pl ? "Usuń składnik" : "Remove ingredient"}
                onClick={() => {
                  confirm(false);
                  setRows(rows.filter((_, j) => j !== i));
                }}
              >
                <Trash2 />
              </Button>
            </div>
            {row.uncertain && (
              <p className="font-semibold text-amber-900">
                {pl
                  ? "Niepewny odczyt — porównaj ze zdjęciem."
                  : "Uncertain reading — check against the photo."}
              </p>
            )}
            <select
              className={selectStyle}
              aria-label={pl ? "Składnik z bazy" : "Catalog ingredient"}
              value={row.choice}
              onChange={(e) => update(i, { choice: e.target.value })}
            >
              <option value="">
                {pl ? "Wybierz składnik…" : "Choose ingredient…"}
              </option>
              <option value="new">
                {pl
                  ? "+ Dodaj do bazy przy zapisie"
                  : "+ Add to catalog on save"}
              </option>
              {catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.supplier ? ` · ${c.supplier}` : ""} ·{" "}
                  {Number(c.costPerUnit)} {priceUnit(c, pl)}
                </option>
              ))}
            </select>
            {row.choice === "new" && (
              <>
                <label className="block">
                  {pl ? "Nowy składnik" : "New ingredient"}
                  <Input
                    value={row.name}
                    maxLength={200}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                </label>
                {lines[i].duplicate && (
                  <p className="text-destructive">
                    {pl
                      ? "Już jest w bazie — wybierz z listy."
                      : "Already in catalog — select from list."}
                  </p>
                )}
                <label className="block">
                  {pl ? "Cena w PLN/kg (puste = 0)" : "PLN/kg (blank = 0)"}
                  <Input
                    inputMode="decimal"
                    value={row.price}
                    onChange={(e) => update(i, { price: e.target.value })}
                  />
                </label>
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              <label>
                {pl ? "Ilość" : "Quantity"}
                <Input
                  className="h-11"
                  inputMode="decimal"
                  placeholder="—"
                  value={row.quantity}
                  onChange={(e) => update(i, { quantity: e.target.value })}
                />
              </label>
              <label>
                {pl ? "Jednostka" : "Unit"}
                <select
                  className={selectStyle}
                  value={row.unit}
                  onChange={(e) => update(i, { unit: e.target.value })}
                >
                  <option value="">—</option>
                  {photoUnits.map((u) => (
                    <option value={u} key={u}>
                      {pl && u === "pcs" ? "szt." : u}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
        ))}
        <Button
          variant="outline"
          disabled={rows.length >= 80}
          onClick={() => {
            confirm(false);
            setRows([...rows, blank]);
          }}
        >
          <Plus />
          {pl ? "Dodaj składnik" : "Add ingredient"}
        </Button>
        <label className="block">
          {pl
            ? "Przygotowanie · każdy krok w osobnej linii"
            : "Instructions · one step per line"}
          <Textarea
            rows={5}
            className="text-base"
            value={steps}
            onChange={(e) => setSteps(e.target.value)}
          />
        </label>
      </div>
      <div className="rounded-lg bg-muted p-3 font-semibold" aria-live="polite">
        {!ready
          ? pl
            ? "Uzupełnij nazwę, dopasowania, ilości i jednostki. Sprawdź ceny."
            : "Check the name, matches, quantities, units and prices."
          : missing
            ? pl
              ? "Brakuje cen — koszt niepełny."
              : "Missing prices — incomplete cost."
            : `${pl ? "Szacowany koszt" : "Estimated cost"}: ${lines.reduce((sum, l) => sum + l.total, 0).toFixed(2)} PLN`}
      </div>
      {lines.some((l) => l.estimatedPiece) && (
        <p>
          {pl
            ? "Bez wagi sztuki przyjmujemy 100 g. Dla dokładnej wyceny podaj ilość w gramach."
            : "When piece weight is unknown we use 100 g. Enter grams for accurate costing."}
        </p>
      )}
      {lines.some((l) => l.estimatedDensity) && (
        <p>
          {pl
            ? "Przy braku gęstości przyjmujemy 1 g/ml."
            : "Unknown density is estimated at 1 g/ml."}
        </p>
      )}
      <label className="flex gap-3 items-start">
        <input
          className="size-5 shrink-0"
          type="checkbox"
          disabled={!ready}
          checked={confirmed}
          onChange={(e) => confirm(e.target.checked)}
        />
        {pl
          ? "Potwierdzam ilości, dopasowania i dodanie wybranych nowych składników."
          : "I confirm amounts, matches and adding the selected new ingredients."}
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button
        className="w-full"
        disabled={!ready || !confirmed || saving}
        onClick={save}
      >
        {saving ? "…" : pl ? "Zapisz przepis" : "Save recipe"}
      </Button>
    </fieldset>
  );
}
