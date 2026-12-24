import { forwardRef } from "react";
import { PRINT_CSS } from "@shared/printTheme";
import { BRANDING } from "@/config/branding";
import { useI18n } from "@/i18n";
import { enProduction, plProduction } from "@/i18n/production";

// The "Print / PDF" button opens the server-rendered document in
// server/production-plan-print.ts. Keep the markup of the two in step.

interface ScaledIngredient {
  name: string;
  originalQuantity: number;
  scaledQuantity: number;
  unit: string;
}

interface ScaledRecipe {
  recipeName: string;
  targetWeight: string;
  targetUnit: string;
  scaleFactor: number;
  ingredients: ScaledIngredient[];
  instructions: string[];
}

interface AggregatedIngredient {
  name: string;
  totalQuantity: number;
  unit: string;
  recipes: string[];
}

interface PrintableProductionPlanProps {
  planName: string;
  planDescription?: string;
  recipes: ScaledRecipe[];
  ingredientList: AggregatedIngredient[];
}

const PrintableProductionPlan = forwardRef<HTMLDivElement, PrintableProductionPlanProps>(({
  planName,
  planDescription,
  recipes,
  ingredientList
}, ref) => {
  const { language } = useI18n();
  const translations = language === "en" ? enProduction : plProduction;
  const t = (key: string, values: Record<string, string | number> = {}) => {
    const entry = translations[key] ?? key;
    return typeof entry === "function" ? entry(values) : entry;
  };
  const locale = language === "en" ? "en-US" : "pl-PL";
  const now = new Date();
  const date = now.toLocaleDateString(locale);
  const time = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });

  return (
    <div ref={ref} className="pp-print">
      <style>{PRINT_CSS}</style>

      <div className="pp-header">
        <div className="pp-brand">
          <img className="pp-logo" src="/logo-pastry-pro-light.png?v=2" alt={BRANDING.productName} />
          <div>
            <h1 className="pp-title">{planName}</h1>
            {planDescription && <p className="pp-subtitle">{planDescription}</p>}
          </div>
        </div>
        <div className="pp-doc">
          <div className="pp-doc-type">{t("title")}</div>
          <div className="pp-doc-date">{date}, {time}</div>
        </div>
      </div>

      <div className="pp-kpis">
        <div className="pp-kpi">
          <div className="pp-kpi-label">{t("recipesInPlan")}</div>
          <div className="pp-kpi-value">{recipes.length}</div>
        </div>
        <div className="pp-kpi">
          <div className="pp-kpi-label">{t("ingredients")}</div>
          <div className="pp-kpi-value">{ingredientList.length}</div>
        </div>
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">{t("recipesInPlan")}</h2>
        {recipes.map((recipe, index) => (
          <div key={index} className="pp-recipe">
            <div className="pp-recipe-head">
              <h3 className="pp-recipe-name">{index + 1}. {recipe.recipeName}</h3>
              <span className="pp-num pp-muted">
                {t("target")} {recipe.targetWeight} {recipe.targetUnit} · {t("scaling")} {recipe.scaleFactor}x
              </span>
            </div>
            <table className="pp-table">
              <thead>
                <tr>
                  <th>{t("ingredient")}</th>
                  <th className="pp-right">{t("quantity")}</th>
                </tr>
              </thead>
              <tbody>
                {recipe.ingredients.map((ing, i) => (
                  <tr key={i}>
                    <td>{ing.name}</td>
                    <td className="pp-num">{ing.scaledQuantity.toFixed(1)} {ing.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {recipe.instructions.length > 0 && (
              <ol className="pp-steps">
                {recipe.instructions.map((step, i) => (
                  <li key={i} className="pp-step">
                    <span className="pp-step-num">{i + 1}</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ))}
      </div>

      <div className="pp-section">
        <h2 className="pp-section-title">{t("shoppingList")}</h2>
        <table className="pp-table">
          <thead>
            <tr>
              <th style={{ width: "40%" }}>{t("ingredient")}</th>
              <th className="pp-right" style={{ width: "20%" }}>{t("quantity")}</th>
              <th>{t("usedInRecipes")}</th>
            </tr>
          </thead>
          <tbody>
            {ingredientList.map((ing, index) => (
              <tr key={index}>
                <td>{ing.name}</td>
                <td className="pp-num">{ing.totalQuantity.toFixed(1)} {ing.unit}</td>
                <td className="pp-muted">{ing.recipes.join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pp-footer">
        <span>{BRANDING.productName} by {BRANDING.creatorName}</span>
        <span>{date}, {time}</span>
      </div>
    </div>
  );
});

PrintableProductionPlan.displayName = "PrintableProductionPlan";

export default PrintableProductionPlan;
