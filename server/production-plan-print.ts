import type {Studio} from "@shared/studio";
import type { ProductionPlanWithDetails, RecipeWithDetails } from "@shared/schema";
import { PRINT_CSS } from "@shared/printTheme";
import { expandRecipeToBaseIngredients, getRecipeBaseWeightGrams } from "@shared/recipeMetrics";

const LABELS = {
  pl: {
    back: "Wróć do aplikacji", print: "Drukuj / Zapisz jako PDF", docType: "Plan produkcji", recipes: "Przepisy", ingredients: "Składniki", ingredient: "Składnik", quantity: "Ilość", target: "Cel", scale: "Skala", shopping: "Lista zakupów — suma składników", total: "Łącznie", usedIn: "Używane w przepisach", subrecipe: "półprodukt", portions: "porcje", pieces: "szt.",
    iosTitle: "Jak zapisać PDF na iPhonie:",
    iosSteps: ["Dotknij Udostępnij (kwadrat ze strzałką w górę) na dole ekranu Safari", "Przewiń w dół i wybierz Drukuj", "Na ekranie podglądu rozsuń dwa palce na miniaturce, aby ją powiększyć", "Gdy otworzy się PDF, ponownie dotknij Udostępnij", "Wybierz Zapisz do Plików, wybierz folder i dotknij Zapisz"],
  },
  en: {
    back: "Back to app", print: "Print / Save as PDF", docType: "Production plan", recipes: "Recipes", ingredients: "Ingredients", ingredient: "Ingredient", quantity: "Quantity", target: "Target", scale: "Scale", shopping: "Shopping list — total ingredients", total: "Total", usedIn: "Used in recipes", subrecipe: "sub-recipe", portions: "portions", pieces: "pcs",
    iosTitle: "How to save a PDF on iPhone:",
    iosSteps: ["Tap Share (the square with an upward arrow) at the bottom of Safari", "Scroll down and select Print", "On the preview screen, spread two fingers on the thumbnail to enlarge it", "When the PDF opens, tap Share again", "Select Save to Files, choose a folder, and tap Save"],
  },
} as const;

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

export function renderProductionPlanPrint(
  plan: ProductionPlanWithDetails,
  recipeMap: Map<string, RecipeWithDetails>,
  language: "pl" | "en",
  studio?:Studio,
): string {
  const t = LABELS[language];
  const locale = language === "en" ? "en-US" : "pl-PL";
  const now = new Date();
  const timestamp = `${now.toLocaleDateString(locale)}, ${now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
  const amount = (quantity: number, unit: string) =>
    `${quantity.toFixed(1)} ${escapeHtml(unit === "portions" ? t.portions : unit === "pcs" || unit === "szt" ? t.pieces : unit)}`;

  const shopping = new Map<string, { name: string; quantity: number; unit: string; recipes: Set<string> }>();

  const recipeSections = plan.productionPlanRecipes.map((planRecipe, index) => {
    const recipe = recipeMap.get(planRecipe.recipeId) ?? planRecipe.recipe;
    const targetGrams = Number(planRecipe.targetWeight) * (planRecipe.targetUnit === "kg" ? 1000 : 1);
    const baseGrams = getRecipeBaseWeightGrams(recipe, recipeMap);
    const scale = baseGrams > 0 ? targetGrams / baseGrams : 1;

    for (const line of expandRecipeToBaseIngredients(recipe, scale, recipeMap)) {
      const key = `${line.ingredientId}::${line.unit}`;
      const entry = shopping.get(key) ?? { name: line.ingredientName, quantity: 0, unit: line.unit, recipes: new Set<string>() };
      entry.quantity += line.quantity;
      entry.recipes.add(line.sourceRecipeName);
      shopping.set(key, entry);
    }

    const ingredientRows = recipe.recipeIngredients.map((ri) =>
      `<tr><td>${escapeHtml(ri.ingredient.name)}</td><td class="pp-num">${amount(Number(ri.quantity) * scale, ri.unit)}</td></tr>`);
    const subrecipeRows = (recipe.recipeSubrecipes ?? []).map((sr) =>
      `<tr><td>${escapeHtml(sr.childRecipe?.name)} <span class="pp-muted">(${t.subrecipe})</span></td><td class="pp-num">${amount(Number(sr.quantity) * scale, sr.unit || "g")}</td></tr>`);
    const steps = (recipe.instructions ?? []).map((step, i) =>
      `<li class="pp-step"><span class="pp-step-num">${i + 1}</span><span>${escapeHtml(step)}</span></li>`).join("");

    return `
  <div class="pp-recipe">
    <div class="pp-recipe-head">
      <h3 class="pp-recipe-name">${index + 1}. ${escapeHtml(recipe.name)}</h3>
      <span class="pp-num pp-muted">${t.target}: ${escapeHtml(Number(planRecipe.targetWeight))} ${escapeHtml(planRecipe.targetUnit)} · ${t.scale}: ${scale.toFixed(2)}x</span>
    </div>
    <table class="pp-table">
      <thead><tr><th>${t.ingredient}</th><th class="pp-right">${t.quantity}</th></tr></thead>
      <tbody>${ingredientRows.concat(subrecipeRows).join("")}</tbody>
    </table>
    ${steps ? `<ol class="pp-steps">${steps}</ol>` : ""}
  </div>`;
  }).join("");

  const shoppingRows = Array.from(shopping.values())
    .sort((a, b) => a.name.localeCompare(b.name, language))
    .map((item) =>
      `<tr><td>${escapeHtml(item.name)}</td><td class="pp-num">${amount(item.quantity, item.unit)}</td><td class="pp-muted">${Array.from(item.recipes).map(escapeHtml).join(", ")}</td></tr>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="${language}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${t.docType} - ${escapeHtml(plan.name)}</title>
<link rel="icon" type="image/png" sizes="32x32" href="/logo-pastry-pro-dark-32.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;700&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 12mm 10mm; }
  body { margin: 0; background: #FFFFFF; }
  .pp-print { max-width: 718px; margin: 0 auto; padding: 20px 16px; }
  .toolbar { padding: 14px 16px; background: #F7F3EE; border-bottom: 1px solid #E6DDD2; font-family: 'Inter', system-ui, sans-serif; color: #2B1B17; }
  .toolbar-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
  .toolbar button { min-height: 44px; padding: 0 20px; border: 1px solid #D5C9BA; border-radius: 10px; background: #FFFFFF; color: #2B1B17; font: 500 15px 'Inter', system-ui, sans-serif; cursor: pointer; }
  .toolbar button.primary { background: #2B1B17; border-color: #2B1B17; color: #F7F3EE; }
  .toolbar button:focus-visible { outline: 2px solid #A47551; outline-offset: 2px; }
  .ios-hint { max-width: 480px; margin: 14px auto 0; font-size: 13px; line-height: 1.6; }
  .ios-hint ol { margin: 4px 0 0; padding-left: 20px; }
  @media (max-width: 560px) {
    .pp-print .pp-header { flex-direction: column; align-items: flex-start; gap: 10px; }
    .pp-print .pp-doc { text-align: left; }
  }
  @media print {
    .no-print { display: none !important; }
    .pp-print { max-width: none; padding: 0; }
    .pp-print .pp-header { flex-direction: row; align-items: center; }
    .pp-print .pp-doc { text-align: right; }
  }
</style>
<style>${PRINT_CSS}</style>
</head>
<body>
<div class="toolbar no-print">
  <div class="toolbar-actions">
    <button type="button" onclick="window.history.back()">${t.back}</button>
    <button type="button" class="primary" onclick="window.print()">${t.print}</button>
  </div>
  <div class="ios-hint" id="ios-hint" style="display:none">
    <b>${t.iosTitle}</b>
    <ol>${t.iosSteps.map((step) => `<li>${step}</li>`).join("")}</ol>
  </div>
</div>
<script>
  var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS) {
    document.getElementById('ios-hint').style.display = 'block';
  } else {
    window.onload = function() { document.fonts.ready.then(function() { window.print(); }); };
  }
</script>
<main class="pp-print">
  <div class="pp-header">
    <div class="pp-brand">
      <img class="pp-logo" src="${escapeHtml(studio?.logo||'/logo-pastry-pro-light.png?v=2')}" alt="${escapeHtml(studio?.logo?studio.name:'Pastry Pro')}">
      <div>
        ${studio?.name?`<div class="pp-studio">${escapeHtml(studio.name)}</div>`:''}
        <h1 class="pp-title">${escapeHtml(plan.name)}</h1>
        ${plan.description ? `<p class="pp-subtitle">${escapeHtml(plan.description)}</p>` : ""}
      </div>
    </div>
    <div class="pp-doc">
      <div class="pp-doc-type">${t.docType}</div>
      <div class="pp-doc-date">${timestamp}</div>
    </div>
  </div>
  <div class="pp-kpis">
    <div class="pp-kpi"><div class="pp-kpi-label">${t.recipes}</div><div class="pp-kpi-value">${plan.productionPlanRecipes.length}</div></div>
    <div class="pp-kpi"><div class="pp-kpi-label">${t.ingredients}</div><div class="pp-kpi-value">${shopping.size}</div></div>
  </div>
  <div class="pp-section">
    <h2 class="pp-section-title">${t.recipes}</h2>${recipeSections}
  </div>
  <div class="pp-section">
    <h2 class="pp-section-title">${t.shopping}</h2>
    <table class="pp-table">
      <thead><tr><th style="width:40%">${t.ingredient}</th><th class="pp-right" style="width:20%">${t.total}</th><th>${t.usedIn}</th></tr></thead>
      <tbody>${shoppingRows}</tbody>
    </table>
  </div>
  <div class="pp-footer"><span>Pastry Pro by Leon Tyrała</span><span>${timestamp}</span></div>
</main>
</body>
</html>`;
}
