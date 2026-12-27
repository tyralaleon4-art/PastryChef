import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { CheckCircle2, Circle, CircleDashed, ChevronRight } from "lucide-react";
import { statuses, type Step } from "@shared/first-steps";
import type { Ingredient, RecipeWithDetails } from "@shared/schema";
import { calculateRecipeMetrics, priceUnit } from "@shared/recipeMetrics";
import { useI18n } from "@/i18n";
import { useFirstSteps } from "@/hooks/use-first-steps";
import { useStudio, StudioForm } from "./studio";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";

import RecipePricingSection from "./recipe-pricing-section";

const labels = {
  name: ["Nazwa pracowni", "Studio name"],
  logo: ["Logo pracowni", "Studio logo"],
  rate: ["Stawka godzinowa", "Hourly rate"],
  margin: ["Domyślna marża", "Default margin"],
  prices: ["Sprawdź cenę składnika", "Check an ingredient price"],
  recipe: ["Pierwsza receptura", "First recipe"],
  quote: ["Pierwsza wycena", "First calculation"],
};
export function FirstSteps({
  recipes,
  createRecipe,
}: {
  recipes: RecipeWithDetails[];
  createRecipe: () => void;
}) {
  const { enabled, query, update } = useFirstSteps();
  const studio = useStudio(enabled);
  const pl = useI18n().language === "pl";
  const [active, set] = useState<Step | null>(null);
  const title = pl ? "Pierwsze kroki w pracowni" : "Studio setup";
  if (!enabled) return null;
  if (query.isError || studio.isError)
    return (
      <Button
        variant="outline"
        onClick={() => {
          query.refetch();
          studio.refetch();
        }}
      >
        {title} · {pl ? "Ponów" : "Retry"}
      </Button>
    );
  if (!query.data || !studio.data) return null;
  const rows = statuses(studio.data, recipes.length > 0, query.data);
  const count = rows.filter((r) => r.done).length;
  const hide = (value: boolean) => update.mutate({ action: "hide", value });
  if (query.data.hidden)
    return (
      <Button
        variant="ghost"
        disabled={update.isPending}
        onClick={() => hide(false)}
      >
        {title} · {count}/7 <ChevronRight size={16} />
      </Button>
    );
  function start(step: Step) {
    return (
      <Button
        variant="ghost"
        className="h-auto min-h-11 flex-1 whitespace-normal justify-start text-left px-1"
        onClick={step === "recipe" ? createRecipe : () => set(step)}
      >
        {labels[step][pl ? 0 : 1]} <ChevronRight size={14} />
      </Button>
    );
  }
  return (
    <Card className="px-4 py-3" data-testid="first-steps">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">
          {title}{" "}
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {count}/7
          </span>
        </h2>
        <Button
          variant="ghost"
          disabled={update.isPending}
          onClick={() => hide(true)}
        >
          {pl ? "Ukryj" : "Hide"}
        </Button>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden my-2">
        <div
          className="h-full bg-secondary transition-all"
          style={{ width: `${(100 * count) / 7}%` }}
        />
      </div>
      <div className="grid lg:grid-cols-2 gap-x-8">
        {rows.map(({ step, done, skipped }) => {
          const Icon = done ? CheckCircle2 : skipped ? CircleDashed : Circle;
          return (
            <div
              key={step}
              className="flex items-center gap-1 border-b last:border-0 min-h-12 text-sm"
            >
              <Icon
                size={17}
                className={
                  done
                    ? "text-success shrink-0"
                    : "text-muted-foreground shrink-0"
                }
              />
              {done ? (
                <span className="px-1 flex-1">
                  {labels[step][pl ? 0 : 1]}{" "}
                  <span className="sr-only">{pl ? "Wykonano" : "Done"}</span>
                </span>
              ) : (
                start(step)
              )}
              {!done && (
                <div className="text-center">
                  {skipped && (
                    <div className="text-xs text-muted-foreground">
                      {pl ? "Pominięto" : "Skipped"}
                    </div>
                  )}
                  <Button
                    className="min-h-10 px-2 text-xs"
                    variant="ghost"
                    disabled={update.isPending}
                    onClick={() =>
                      update.mutate({ action: "skip", step, value: !skipped })
                    }
                  >
                    {skipped
                      ? pl
                        ? "Przywróć"
                        : "Resume"
                      : pl
                        ? "Pomiń"
                        : "Skip"}
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Dialog
        open={!!active}
        onOpenChange={(v) => {
          if (!v) set(null);
        }}
      >
        <DialogContent className="w-[94vw] max-h-[88dvh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle>{active && labels[active][pl ? 0 : 1]}</DialogTitle>
          </DialogHeader>
          {active === "prices" ? (
            <ReviewPrice close={() => set(null)} />
          ) : active === "quote" ? (
            <Quote recipes={recipes} />
          ) : (
            active && (
              <StudioForm initial={studio.data} onSaved={() => set(null)} />
            )
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
function ReviewPrice({ close }: { close: () => void }) {
  const pl = useI18n().language === "pl";
  const { update } = useFirstSteps();
  const { data, isError, refetch } = useQuery<Ingredient[]>({
    queryKey: ["/api/ingredients"],
  });
  const [id, set] = useState("");
  const item = data?.find((i) => i.id === id);
  return (
    <div className="grid gap-4 min-w-0 text-sm">
      <p>
        {pl
          ? "Ceny startowe są przykładowe. Porównaj cenę (za kg lub sztukę) z ostatnią fakturą. Jeśli jest inna, popraw ją w składnikach i wróć tutaj."
          : "Starter prices are examples. Compare the price (per kg or piece) with your latest invoice. If it differs, edit it in Ingredients and return here."}
      </p>
      {isError ? (
        <Button onClick={() => refetch()}>{pl ? "Ponów" : "Retry"}</Button>
      ) : (
        <select
          className="w-full min-w-0 rounded border p-2 text-base bg-background"
          value={id}
          aria-label={pl ? "Składnik" : "Ingredient"}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">
            {pl ? "Wybierz składnik" : "Choose ingredient"}
          </option>
          {data?.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      )}
      {item && (
        <>
          <strong>{Number(item.costPerUnit)} {priceUnit(item, pl)}</strong>
          <Button
            disabled={update.isPending}
            onClick={() =>
              update.mutate(
                { action: "prices", id, price: Number(item.costPerUnit) },
                { onSuccess: close },
              )
            }
          >
            {pl ? "Potwierdzam cenę" : "Confirm price"}
          </Button>
        </>
      )}
      <Link className="underline py-2" href="/ingredients">
        {pl
          ? "Edytuj składniki lub wczytaj fakturę"
          : "Edit ingredients or import invoice"}
      </Link>
    </div>
  );
}
function Quote({ recipes }: { recipes: RecipeWithDetails[] }) {
  const pl = useI18n().language === "pl";
  const [id, set] = useState("");
  const recipe = recipes.find((r) => r.id === id);
  if (!recipes.length)
    return (
      <p>
        {pl
          ? "Najpierw zapisz recepturę ze składnikami."
          : "Save a recipe with ingredients first."}
      </p>
    );
  const cost = recipe
    ? calculateRecipeMetrics(recipe, new Map(recipes.map((r) => [r.id, r])))
        .totalCost
    : 0;
  return (
    <div className="min-w-0 space-y-3">
      <select
        aria-label={pl ? "Receptura" : "Recipe"}
        className="w-full min-w-0 p-2 border rounded bg-background"
        value={id}
        onChange={(e) => set(e.target.value)}
      >
        <option value="">{pl ? "Wybierz recepturę" : "Choose recipe"}</option>
        {recipes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      {recipe &&
        (cost > 0 ? (
          <RecipePricingSection
            key={id}
            recipeId={id}
            totalCost={cost}
            defaultPortions={recipe.servings || 1}
          />
        ) : (
          <p>
            {pl
              ? "Uzupełnij ilości i ceny składników."
              : "Check ingredient quantities and prices."}
          </p>
        ))}
    </div>
  );
}
