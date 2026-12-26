import type {Studio} from "@shared/studio";
import { portionQuantity } from "@shared/portions";
import { forwardRef } from "react";
import type { RecipeWithDetails } from "@shared/schema";
import { PRINT_CSS } from "@shared/printTheme";
import { formatQuantity } from "@shared/unitConversion";
import { BRANDING } from "@/config/branding";
import { allergenLabels } from "@/lib/allergens";
import { useI18n } from "@/i18n";

/** Printed width: A4 (210 mm) minus 10 mm margins, at 96 dpi. */
export const PRINT_WIDTH_PX = 718;

export interface PrintableIngredient {
  ingredientId: string;
  ingredientName: string;
  scaledQuantity: number;
  scaledUnit: string;
  isSubrecipe?: boolean;
  weightGrams: number;
  /** Cost of the scaled line in PLN; undefined when no price is known. */
  lineCost?: number;
}

interface PrintableRecipeProps {
  recipe: RecipeWithDetails;
  studio?:Studio;
  author: string;
  language: string;
  scaledIngredients: PrintableIngredient[];
  targetPortions?: number;
  preciseQuantities?: boolean;
  scaleFactor: number;
  totalCost: number;
  /** Aggregated over ingredients and sub-recipes. */
  allergens: string[];
  isVegan: boolean;
  isGlutenFree: boolean;
  isLactoseFree: boolean;
}

const PrintableRecipe = forwardRef<HTMLDivElement, PrintableRecipeProps>(({
  recipe,
  author,studio,
  language,
  scaledIngredients,
  targetPortions, preciseQuantities,
  scaleFactor,
  totalCost,
  allergens,
  isVegan,
  isGlutenFree,
  isLactoseFree,
}, ref) => {
  const { t } = useI18n();
  const isPolish = language.toLowerCase().startsWith("pl");
  const locale = isPolish ? "pl-PL" : "en-US";
  const now = new Date();
  const date = now.toLocaleDateString(locale);
  const time = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });

  const labels = isPolish ? {
    docType: "Karta technologiczna",
    printed: "Data wydruku",
    author: "Autor",
    totalWeight: "Waga całkowita",
    yield: "Wydajność",
    yieldPortions: "Wydajność / porcje",
    portions: "porcji",
    scale: "Skala",
    unspecified: "Nie określono",
    materialCost: "Koszt surowców",
    costPerKg: "Koszt za kg",
    perPortion: "/ porcję",
    ingredients: "Składniki",
    ingredient: "Składnik",
    quantity: "Ilość",
    share: "Udział",
    cost: "Koszt",
    total: "Suma",
    subrecipe: "półprodukt",
    portionsUnit: "porcje",
    piecesUnit: "szt.",
    instructions: "Instrukcja wykonania",
    allergens: "Alergeny",
    vegan: "Wegańskie",
    glutenFree: "Bez glutenu",
    lactoseFree: "Bez laktozy",
    created: "Utworzono w",
  } : {
    docType: "Technical sheet",
    printed: "Printed",
    author: "Author",
    totalWeight: "Total weight",
    yield: "Yield",
    yieldPortions: "Yield / portions",
    portions: "portions",
    scale: "Scale",
    unspecified: "Not specified",
    materialCost: "Ingredient cost",
    costPerKg: "Cost per kg",
    perPortion: "/ portion",
    ingredients: "Ingredients",
    ingredient: "Ingredient",
    quantity: "Quantity",
    share: "Share",
    cost: "Cost",
    total: "Total",
    subrecipe: "sub-recipe",
    portionsUnit: "portions",
    piecesUnit: "pcs",
    instructions: "Instructions",
    allergens: "Allergens",
    vegan: "Vegan",
    glutenFree: "Gluten-free",
    lactoseFree: "Lactose-free",
    created: "Created in",
  };

  const totalWeight = scaledIngredients.reduce((sum, ing) => sum + ing.weightGrams, 0);
  const costPerKg = totalWeight > 0 ? totalCost / (totalWeight / 1000) : 0;
  const yieldGrams = Number(recipe.totalYieldGrams || 0) * scaleFactor;
  const portions = targetPortions ?? Number(recipe.servings || 0) * scaleFactor;

  const unitLabel = (unit: string) =>
    unit === "portions" ? labels.portionsUnit : unit === "pcs" || unit === "szt" ? labels.piecesUnit : unit;

  const subtitle = [recipe.category?.name, author && `${labels.author}: ${author}`].filter(Boolean).join(" · ");
  const diets = [
    isVegan && labels.vegan,
    isGlutenFree && labels.glutenFree,
    isLactoseFree && labels.lactoseFree,
  ].filter((label): label is string => Boolean(label));
  const instructions = (recipe.instructions || []).filter((step) => step.trim());

  return (
    <div ref={ref} className="pp-print" style={{ width: PRINT_WIDTH_PX }}>
      <style>{PRINT_CSS}</style>

      <div className="pp-header">
        <div className="pp-brand">
          <img className="pp-logo" src={studio?.logo||"/logo-pastry-pro-light.png?v=2"} alt={studio?.logo?studio.name:BRANDING.productName} />
          <div>
            {studio?.name&&<div className="pp-studio">{studio.name}</div>}
            <h1 className="pp-title">{recipe.name}</h1>
            {subtitle && <p className="pp-subtitle">{subtitle}</p>}
          </div>
        </div>
        <div className="pp-doc">
          <div className="pp-doc-type">{labels.docType}</div>
          <div className="pp-doc-date">{labels.printed}: {date}</div>
        </div>
      </div>

      <div className="pp-kpis">
        <div className="pp-kpi">
          <div className="pp-kpi-label">{labels.totalWeight}</div>
          <div className="pp-kpi-value">{totalWeight.toFixed(0)} g</div>
          <div className="pp-kpi-note">{labels.scale}: {scaleFactor.toFixed(2)}x</div>
        </div>
        <div className="pp-kpi">
          <div className="pp-kpi-label">{portions > 0 ? labels.yieldPortions : labels.yield}</div>
          <div className="pp-kpi-value">{yieldGrams > 0 ? `${yieldGrams.toFixed(0)} g` : "—"}</div>
          <div className="pp-kpi-note">
            {portions > 0
              ? `${portionQuantity(portions)} ${labels.portions}`
              : yieldGrams > 0 ? "" : labels.unspecified}
          </div>
        </div>
        <div className="pp-kpi">
          <div className="pp-kpi-label">{labels.materialCost}</div>
          <div className="pp-kpi-value">{totalCost.toFixed(2)} PLN</div>
        </div>
        <div className="pp-kpi">
          <div className="pp-kpi-label">{labels.costPerKg}</div>
          <div className="pp-kpi-value">{costPerKg.toFixed(2)} PLN</div>
          {portions > 0 && (
            <div className="pp-kpi-note">{(totalCost / portions).toFixed(2)} PLN {labels.perPortion}</div>
          )}
        </div>
      </div>

      {diets.length > 0 && (
        <div className="pp-tags">
          {diets.map((diet) => <span key={diet} className="pp-pill">{diet}</span>)}
        </div>
      )}

      <div className="pp-section">
        <h2 className="pp-section-title">{labels.ingredients}</h2>
        <table className="pp-table">
          <thead>
            <tr>
              <th>{labels.ingredient}</th>
              <th className="pp-right">{labels.quantity}</th>
              <th className="pp-right">{labels.share}</th>
              <th className="pp-right">{labels.cost} (PLN)</th>
            </tr>
          </thead>
          <tbody>
            {scaledIngredients.map((ing) => (
              <tr key={ing.ingredientId}>
                <td>
                  {ing.ingredientName}
                  {ing.isSubrecipe && <span className="pp-muted"> ({labels.subrecipe})</span>}
                </td>
                <td className="pp-num">{preciseQuantities ? portionQuantity(ing.scaledQuantity) : formatQuantity(ing.scaledQuantity, ing.scaledUnit)} {unitLabel(ing.scaledUnit)}</td>
                <td className="pp-num">
                  {(totalWeight > 0 ? (ing.weightGrams / totalWeight) * 100 : 0).toFixed(1)}%
                </td>
                <td className="pp-num">{ing.lineCost === undefined ? "—" : ing.lineCost.toFixed(2)}</td>
              </tr>
            ))}
            <tr className="pp-total">
              <td>{labels.total}</td>
              <td className="pp-num">{totalWeight.toFixed(0)} g</td>
              <td className="pp-num">100.0%</td>
              <td className="pp-num">{totalCost.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {instructions.length > 0 && (
        <div className="pp-section">
          <h2 className="pp-section-title">{labels.instructions}</h2>
          <ol className="pp-steps">
            {instructions.map((step, index) => (
              <li key={index} className="pp-step">
                <span className="pp-step-num">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {allergens.length > 0 && (
        <div className="pp-allergens">
          <div className="pp-allergens-title">{labels.allergens}</div>
          <div className="pp-tags">
            {allergenLabels(allergens, t).map((allergen) => (
              <span key={allergen} className="pp-pill">{allergen}</span>
            ))}
          </div>
        </div>
      )}

      <div className="pp-footer">
        <span>{labels.created} {BRANDING.productName} by {BRANDING.creatorName}</span>
        <span>{date}, {time}</span>
      </div>
    </div>
  );
});

PrintableRecipe.displayName = "PrintableRecipe";

export default PrintableRecipe;
