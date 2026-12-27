import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { BaseItem } from "@shared/starter";
import { normalizeIngredientText as norm } from "@shared/ingredient-similarity";
import { field, type Props } from "./index";
export function Items({ data, send, t }: Props) {
  const [q, search] = useState(""),
    [cat, filter] = useState(""),
    [edit, setEdit] = useState<BaseItem>();
  const groups = Array.from(new Set(data.items.map((i) => i.category))).sort(
    (a, b) => a.localeCompare(b, "pl"),
  );
  const list = data.items.filter(
    (i) => (!cat || i.category === cat) && norm(i.name).includes(norm(q)),
  );
  return (
    <>
      <p>
        {t(
          "Nowe konta otrzymują prywatną kopię. Do istniejących kont dodasz brakujące pozycje w zakładce „Uzupełnij konta”.",
          "New accounts receive a private copy. Add missing entries to existing accounts with Distribute.",
        )}
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <strong className="mr-auto">
          {data.items.length} {t("składników", "ingredients")} · {groups.length}{" "}
          {t("kategorii", "categories")}
        </strong>
        <Button
          variant="outline"
          onClick={() =>
            setEdit({
              id: "",
              name: "",
              category: cat,
              unit: "kg",
              price: 0,
              weight: null,
              allergens: [],
            })
          }
        >
          {t("+ Dodaj składnik", "+ Add ingredient")}
        </Button>
      </div>
      <datalist id="kit-cats">
        {groups.map((g) => (
          <option value={g} key={g} />
        ))}
      </datalist>
      {edit ? (
        <form
          className="rounded-lg bg-muted p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
          key={edit.id}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const v = (k: string) => String(f.get(k) ?? "").trim();
            if (
              await send({
                action: "item",
                item: {
                  id: edit.id,
                  name: v("name"),
                  category: v("category"),
                  unit: v("unit"),
                  price: Number(v("price")),
                  weight: Number(v("weight")) || null,
                  allergens: v("allergens")
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                },
              })
            )
              setEdit(undefined);
          }}
        >
          <label>
            {t("Nazwa", "Name")}
            <input
              className={field}
              name="name"
              required
              autoFocus
              defaultValue={edit.name}
            />
          </label>
          <label>
            {t(
              "Kategoria • wybierz lub wpisz nową",
              "Category • choose or type a new one",
            )}
            <input
              className={field}
              name="category"
              list="kit-cats"
              required
              defaultValue={edit.category}
            />
          </label>
          <label>
            {t("Cena orientacyjna (PLN)", "Sample price (PLN)")}
            <input
              className={field}
              type="number"
              min="0"
              step="0.0001"
              name="price"
              required
              defaultValue={edit.price}
            />
          </label>
          <label>
            {t("Jednostka", "Unit")}
            <select className={field} name="unit" defaultValue={edit.unit}>
              <option>kg</option>
              <option value="szt">{t("szt.", "piece")}</option>
            </select>
          </label>
          <label>
            {t("Waga jednej sztuki (g)", "Piece weight (g)")}
            <input
              className={field}
              name="weight"
              type="number"
              min="0.001"
              step="0.001"
              defaultValue={edit.weight ?? ""}
            />
          </label>
          <label>
            {t(
              "Alergeny oddzielone przecinkami",
              "Allergens separated by commas",
            )}
            <input
              className={field}
              name="allergens"
              defaultValue={edit.allergens.join(", ")}
            />
          </label>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit">{t("Zapisz", "Save")}</Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEdit(undefined)}
            >
              {t("Anuluj", "Cancel")}
            </Button>
            {edit.id && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  if (
                    window.confirm(
                      `${edit.name} — ` +
                        t(
                          "Usunąć tylko z bazy startowej? Receptury nadal mogą zawierać ten składnik.",
                          "Remove only from starter ingredients? Recipes may still include it.",
                        ),
                    )
                  )
                    void send({ action: "remove", id: edit.id });
                }}
              >
                {t("Usuń z bazy", "Remove from kit")}
              </Button>
            )}
          </div>
        </form>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              className={field}
              type="search"
              value={q}
              placeholder={t("Szukaj składnika", "Search ingredients")}
              onChange={(e) => search(e.target.value)}
            />
            <select
              className={field}
              value={cat}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">
                {t("Wszystkie kategorie", "All categories")}
              </option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </div>
          {cat && (
            <button
              className="underline"
              onClick={() => {
                const to = window
                  .prompt(
                    t(
                      "Nowa nazwa kategorii dla całej grupy",
                      "Rename the entire category",
                    ),
                    cat,
                  )
                  ?.trim();
                if (to && to !== cat)
                  void send({ action: "category", from: cat, to });
              }}
            >
              {t("Zmień nazwę kategorii", "Rename category")}
            </button>
          )}
          <div className="max-h-80 overflow-y-auto divide-y">
            {list.map((i) => (
              <button
                key={i.id}
                className="w-full flex items-center py-3 gap-3 text-left hover:bg-muted"
                onClick={() => setEdit(i)}
              >
                <span className="flex-1 break-words min-w-0">
                  <b>{i.name}</b>
                  <span className="block text-xs text-muted-foreground">
                    {i.category} · {i.allergens.join(", ")}
                  </span>
                </span>
                <span>
                  {i.price} PLN/{i.unit}
                </span>
                <span className="underline">{t("Edytuj", "Edit")}</span>
              </button>
            ))}
            {!list.length && t("Brak wyników", "No results")}
          </div>
        </>
      )}
    </>
  );
}
