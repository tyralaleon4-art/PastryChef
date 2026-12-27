import { useState } from "react";
import { Button } from "@/components/ui/button";
import { field, type Props } from "./index";
import type { Gift, Preview } from "@shared/starter";
function Contents({ gift, t }: { gift: Gift; t: Props["t"] }) {
  return (
    <div className="max-h-72 overflow-auto space-y-3 p-2 text-sm break-words">
      {gift.parts.map((p) => (
        <div key={p.id} className="border-t pt-2">
          <strong>{p.name}</strong>
          {p.servings && ` · ${p.servings} ${t("porcji", "servings")}`}
          <p>{p.description}</p>
          <ul>
            {p.lines.map((l, i) => (
              <li key={i}>
                {l.item.name} · {l.quantity} {l.unit}
              </li>
            ))}
            {p.children.map((l, i) => (
              <li key={"c" + i}>
                {gift.parts.find((p) => p.id === l.id)?.name} · {l.quantity}{" "}
                {l.unit}
              </li>
            ))}
          </ul>
          <ol className="list-decimal pl-5">
            {p.instructions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      ))}
    </div>
  );
}
export function Gifts({ data, send, t }: Props) {
  const [id, select] = useState(""),
    [draft, review] = useState<{ gift: Gift; stamp: string }>();
  return (
    <>
      <p>
        {t(
          "Wybierz własny przepis. Klient dostanie niezależną kopię z instrukcjami i półproduktami. Ceny, dostawcy, zdjęcia i prywatne notatki nie są kopiowane.",
          "Choose your recipe. Clients receive independent copies with instructions and components, without your prices, suppliers, images or private notes.",
        )}
      </p>
      {data.sources.length ? (
        <div className="flex gap-2 flex-wrap">
          <select
            className={field + " sm:flex-1"}
            value={id}
            onChange={(e) => {
              select(e.target.value);
              review(undefined);
            }}
          >
            <option value="">
              {t("Wybierz z moich receptur", "Choose from my recipes")}
            </option>
            {data.sources.map((s) => (
              <option value={s.id} key={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <Button
            disabled={!id || data.gifts.some((g) => g.id === id)}
            onClick={async () => review(await send({ action: "gift", id }))}
          >
            {t("Sprawdź zawartość", "Review contents")}
          </Button>
        </div>
      ) : (
        <p>
          {t(
            "Najpierw zapisz przepis w zakładce Receptury.",
            "First save a recipe in Recipes.",
          )}
        </p>
      )}
      {draft && (
        <div className="p-3 bg-muted rounded-xl space-y-3">
          <p>
            {t(
              "Sprawdź też opisy i instrukcje. Ta wersja będzie dostępna dla administratorów do rozdawania. Późniejsze zmiany Twojego przepisu pozostaną prywatne.",
              "Check descriptions and instructions. Administrators can distribute this snapshot. Future personal edits stay private.",
            )}
          </p>
          <Contents gift={draft.gift} t={t} />
          <Button
            onClick={() => send({ action: "gift", id, stamp: draft.stamp })}
          >
            {t("Dodaj do puli darmowych", "Add to free library")}
          </Button>
        </div>
      )}
      <h4 className="font-semibold">
        {t("Do rozdania", "Available gifts")} · {data.gifts.length}
      </h4>
      {data.gifts.map((g) => (
        <div key={g.id} className="border p-3 rounded-xl space-y-2">
          <details>
            <summary className="cursor-pointer font-semibold">
              {g.name} · {g.parts.length}{" "}
              {t("receptur łącznie", "recipes including components")}
            </summary>
            <Contents gift={g} t={t} />
          </details>
          <div className="flex flex-wrap justify-between gap-3">
            <label className="flex gap-2 items-center">
              <input
                type="checkbox"
                checked={g.auto}
                onChange={() => {
                  if (
                    window.confirm(
                      g.name +
                        " — " +
                        (g.auto
                          ? t(
                              "Wyłączyć dodawanie nowym kontom?",
                              "Stop adding to new accounts?",
                            )
                          : t(
                              "Dodawać automatycznie każdemu nowemu klientowi?",
                              "Add automatically to all new clients?",
                            )),
                    )
                  )
                    void send({ action: "auto", id: g.id, auto: !g.auto });
                }}
              />
              {t("Dodawaj nowym kontom", "Add to new accounts")}
            </label>
            <button
              className="text-destructive underline"
              onClick={() => {
                if (
                  window.confirm(
                    t(
                      "Wycofać z puli? Rozdane kopie pozostaną u klientów.",
                      "Remove from the library? Clients will keep existing copies.",
                    ),
                  )
                )
                  void send({ action: "withdraw", id: g.id });
              }}
            >
              {t("Wycofaj", "Remove")}
            </button>
          </div>
        </div>
      ))}
      <p className="text-muted-foreground">
        {t(
          "Aby przekazać przepis obecnym klientom, wybierz „Uzupełnij konta”.",
          "Use Distribute to give recipes to existing clients.",
        )}
      </p>
    </>
  );
}
export function Distribution({ data, send, t }: Props) {
  const [target, setTarget] = useState(""),
    [base, setBase] = useState(false),
    [gifts, setGifts] = useState<string[]>([]),
    [preview, setPreview] = useState<Preview>();
  const demo = data.targets.find((a) => a.id === target)?.role === "demo";
  const payload = { action: "deliver", target, base, gifts };
  const total = preview?.rows.reduce((r, x) => r + x.items + x.recipes, 0) ?? 0;
  return (
    <>
      <p>
        {t(
          "Dodaj tylko brakujące pozycje. Nie zmieniamy istniejących receptur, cen, dostawców ani magazynu. Składniki łączymy według nazwy i jednostki.",
          "Only missing items will be added. Existing recipes, prices, suppliers and inventory stay unchanged. Ingredients match by name and unit.",
        )}
      </p>
      <select
        className={field}
        value={target}
        onChange={(e) => {
          setTarget(e.target.value);
          setGifts([]);
          setPreview(undefined);
        }}
      >
        <option value="">{t("Wybierz odbiorcę", "Choose recipients")}</option>
        <option value="all">
          {t(
            "Wszyscy klienci (bez administratorów i demo)",
            "All clients (excluding admins and demo)",
          )}
        </option>
        {data.targets.map((a) => (
          <option key={a.id} value={a.id}>
            {a.username}
            {a.role !== "user" ? ` · ${a.role}` : ""}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 py-2 font-semibold">
        <input
          type="checkbox"
          checked={base}
          onChange={() => {
            setBase(!base);
            setPreview(undefined);
          }}
        />
        {t("Uzupełnij bazowe składniki", "Add missing starter ingredients")} (
        {data.items.length})
      </label>
      {demo ? (
        <p>
          {t(
            "Do publicznego demo możesz dodać tylko składniki.",
            "Only ingredients can be sent to the public demo.",
          )}
        </p>
      ) : (
        <>
          <p className="font-medium">
            {t("Darmowe receptury", "Free recipes")}
          </p>
          {data.gifts.map((g) => (
            <label className="flex gap-2 items-center" key={g.id}>
              <input
                type="checkbox"
                checked={gifts.includes(g.id)}
                onChange={() => {
                  setPreview(undefined);
                  setGifts(
                    gifts.includes(g.id)
                      ? gifts.filter((x) => x !== g.id)
                      : [...gifts, g.id],
                  );
                }}
              />
              {g.name}
            </label>
          ))}
          <p className="text-muted-foreground">
            {t(
              "Razem z przepisem dodamy potrzebne półprodukty i składniki. Pozycje spoza bazy mają cenę 0 zł do uzupełnienia. Kopie trafią do kategorii Pastry Pro.",
              "Includes components and required ingredients. Prices outside the kit start at PLN 0. Copies appear in the Pastry Pro category.",
            )}
          </p>
        </>
      )}
      <Button
        disabled={!target || (!base && !gifts.length)}
        variant="outline"
        onClick={async () => setPreview(await send(payload))}
      >
        {t("Pokaż podsumowanie", "Preview changes")}
      </Button>
      {preview && (
        <div className="bg-muted p-4 space-y-3 rounded-xl">
          <strong role="status">
            {preview.stamp
              ? total
                ? t("Do dodania", "To add")
                : t("Nic nie brakuje", "Nothing missing")
              : t("Dodano", "Added")}{" "}
            · {total}
          </strong>
          <div className="max-h-72 overflow-y-auto divide-y">
            {preview.rows.map((r) => (
              <p key={r.name} className="py-2 break-words">
                <b>{r.name}</b> · {t("składniki", "ingredients")}: {r.items} ·{" "}
                {t("receptury", "recipes")}: {r.recipes} ·{" "}
                {t("pominięte", "skipped")}: {r.skipped}
                {!!r.free.length && (
                  <span className="block">+ {r.free.join(", ")}</span>
                )}
                {!!r.conflicts.length && (
                  <span className="block">
                    {t("Już na koncie: ", "Already present: ")}
                    {r.conflicts.join(", ")}
                  </span>
                )}
              </p>
            ))}
          </div>
          {!!total && !!preview.stamp && (
            <>
              <p>
                {t(
                  "Kopie pozostaną na kontach nawet po wycofaniu z bazy.",
                  "Copies stay on accounts even after removal from the kit.",
                )}
              </p>
              <Button
                onClick={async () =>
                  setPreview(await send({ ...payload, stamp: preview.stamp }))
                }
              >
                {t("Potwierdź dodanie", "Confirm addition")} (
                {preview.rows.length})
              </Button>
            </>
          )}
        </div>
      )}
    </>
  );
}
