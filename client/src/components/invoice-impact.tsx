import { useQuery } from "@tanstack/react-query";
import type { RecipeWithDetails } from "@shared/schema";
import { calculateRecipeMetrics } from "@shared/recipeMetrics";
import { useI18n } from "@/i18n";
import { Button } from "./ui/button";

export function InvoiceImpact({
  ids,
  close,
}: {
  ids: string[];
  close: () => void;
}) {
  const pl = useI18n().language === "pl";
  const query = useQuery<RecipeWithDetails[]>({
    queryKey: ["/api/recipes"],
    staleTime: 0,
  });
  const items = query.data ?? [];
  const touched = new Set(
    items
      .filter((recipe) =>
        recipe.recipeIngredients.some((line) =>
          ids.includes(line.ingredientId),
        ),
      )
      .map((recipe) => recipe.id),
  );
  // Include indirect parents even when recipes are returned in reverse dependency order.
  let count = -1;
  while (touched.size !== count) {
    count = touched.size;
    for (const r of items)
      if (r.recipeSubrecipes?.some((s) => touched.has(s.childRecipeId)))
        touched.add(r.id);
  }
  const map = new Map(items.map((r) => [r.id, r]));
  return (
    <section
      className="mb-4 rounded-xl border bg-card p-4 text-sm"
      aria-live="polite"
    >
      <div className="flex justify-between gap-3 items-center">
        <h3 className="font-semibold">
          {pl
            ? "Aktualne koszty powiązanych receptur"
            : "Updated costs of linked recipes"}
        </h3>
        <Button variant="ghost" onClick={close}>
          {pl ? "Zamknij" : "Close"}
        </Button>
      </div>
      {query.isFetching ? (
        "…"
      ) : query.isError || !query.data ? (
        <Button onClick={() => query.refetch()}>
          {pl ? "Ponów wczytywanie" : "Retry loading"}
        </Button>
      ) : count === 0 ? (
        <p>{pl ? "Brak powiązanych receptur." : "No linked recipes."}</p>
      ) : (
        <ul className="max-h-60 overflow-auto">
          {items
            .filter((r) => touched.has(r.id))
            .map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-3 border-t py-2"
              >
                <span className="break-words min-w-0">{r.name}</span>
                <strong className="tabular-nums shrink-0">
                  {calculateRecipeMetrics(r, map).totalCost.toFixed(2)} PLN
                </strong>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
