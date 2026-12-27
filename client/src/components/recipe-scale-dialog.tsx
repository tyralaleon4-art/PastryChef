import {useStudio} from "./studio";
import { batchPortions, portionQuantity, portionScale } from "@shared/portions";
import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Calculator, Copy, FileText, AlertTriangle, Layers, CircleDot } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { calculateRecipeWeight, scaleQuantity, formatQuantity } from "@shared/unitConversion";
import {
  calculatePanScaleFactor,
  calculateRecipeMetrics,
  convertIngredientToGrams,
  ingredientCost,
  getRecipeBaseWeightGrams,
} from "@shared/recipeMetrics";
import PrintableRecipe, { PRINT_WIDTH_PX } from "./printable-recipe";
import RecipePricingSection from "./recipe-pricing-section";
import type { RecipeWithDetails, Ingredient } from "@shared/schema";
import { BRANDING } from "@/config/branding";

interface RecipeScaleDialogProps {
  trigger?: React.ReactNode;
  recipe?: RecipeWithDetails; // Pre-selected recipe
  defaultMode?: "weight" | "pan" | "portions";
}

interface ScaledIngredient {
  ingredientId: string;
  ingredientName: string;
  originalQuantity: number;
  originalUnit: string;
  scaledQuantity: number;
  scaledUnit: string;
  weightGrams: number;
  lineCost?: number;
  isSubrecipe?: boolean;
}

const PRESET_DIAMETERS = [14, 16, 18, 20, 22, 24, 26, 28];

export default function RecipeScaleDialog({
  trigger,
  recipe,
  defaultMode = "weight",
}: RecipeScaleDialogProps) {
  const [open, setOpen] = useState(false);
  const [scaleMode, setScaleMode] = useState<"weight" | "pan" | "portions">(defaultMode);
  const [selectedRecipeId, setSelectedRecipeId] = useState(recipe?.id || "");
  const [baseInput, setBaseInput] = useState<string>();
  const [targetInput, setTargetInput] = useState("");
  const [targetWeight, setTargetWeight] = useState("");
  const [targetUnit, setTargetUnit] = useState("g");
  const [baseDiameter, setBaseDiameter] = useState("18");
  const [targetDiameter, setTargetDiameter] = useState("24");
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [readyPdfFile, setReadyPdfFile] = useState<File | null>(null);
  const { toast } = useToast();
  const { user } = useAuth();
  const studio=useStudio(open);
  const printRef = useRef<HTMLDivElement>(null);
  const isPolish = user?.language?.toLowerCase().startsWith("pl") ?? true;
  const language = isPolish ? "pl" : "en";
  const author = user?.displayName || user?.username || "";

  const messages = isPolish
    ? {
        dialogTitle: "Kalkulator skalowania receptury",
        dialogDescription: "Przelicz według wagi, rozmiaru formy lub liczby porcji.",
        scaleRecipe: "Skaluj recepturę",
        modeWeight: "Skaluj wagowo",
        modePan: "Przelicz rant / formę",
        selectRecipe: "Wybierz recepturę",
        chooseRecipe: "Wybierz recepturę do przeskalowania",
        targetWeight: "Docelowa waga",
        baseDiameter: "Średnica bazowa (cm)",
        targetDiameter: "Średnica docelowa (cm)",
        customDiameter: "lub wpisz własną (cm)",
        panMultiplierHint: (d1: number, d2: number, factor: number) =>
          `Rant ${d1} cm → ${d2} cm · mnożnik (${d2}/${d1})² = ${factor.toFixed(2)}x`,
        originalWeight: "Waga początkowa:",
        targetWeightLabel: "Waga docelowa:",
        scale: "Skala:",
        vegan: "Wegańskie",
        glutenFree: "Bez glutenu",
        lactoseFree: "Bez laktozy",
        missingConversionData: "Brak danych przeliczeniowych — użyto obliczeń zastępczych",
        additionalMissingData: (count: number) => `... i ${count} więcej`,
        scaledIngredients: "Przeskalowane składniki i półprodukty",
        copy: "Kopiuj",
        downloadPdf: "Pobierz PDF",
        savePdf: "Zapisz PDF",
        ingredient: "Składnik / Półprodukt",
        original: "Początkowo",
        scaled: "Po przeskalowaniu",
        percentage: "Procent",
        estimatedCost: "Koszt surowców:",
        unableToCalculate: "Nie można obliczyć skalowania tej receptury.",
        unableToCalculateHint: "Sprawdź dane składników lub dodaj do receptury całkowitą wagę wydajności.",
        unknownIngredient: "Nieznany składnik",
        subrecipeTag: "Półprodukt",
        portionsUnit: "porcje",
        recipeClipboardLabel: "Receptura",
        targetWeightClipboardLabel: "Docelowa waga",
        originalWeightClipboardLabel: "Waga początkowa",
        scaleFactorClipboardLabel: "Współczynnik skalowania",
        scaledIngredientsClipboardLabel: "Przeskalowane składniki",
        copiedTitle: "Skopiowano do schowka",
        copiedDescription: "Przeskalowana receptura została skopiowana do schowka.",
        copyFailedTitle: "Kopiowanie nie powiodło się",
        copyFailedDescription: "Nie udało się skopiować przeskalowanej receptury do schowka.",
        pdfDownloadedTitle: "Pobrano PDF",
        pdfDownloadedDescription: "Przeskalowana receptura została pobrana jako plik PDF.",
        pdfReadyTitle: "PDF jest gotowy",
        pdfReadyDescription: "Dotknij teraz „Zapisz PDF”, a następnie wybierz „Zapisz w Plikach”.",
        pdfSharedTitle: "PDF jest gotowy",
        pdfSharedDescription: "Wybierz „Zapisz w Plikach” lub inną aplikację.",
        downloadFailedTitle: "Pobieranie nie powiodło się",
        downloadFailedDescription: "Wystąpił błąd podczas generowania PDF. Spróbuj ponownie.",
        scaledRecipe: "Przeskalowana receptura",
      }
    : {
        dialogTitle: "Recipe Scale Calculator",
        dialogDescription: "Scale by weight, pan size or number of portions.",
        scaleRecipe: "Scale Recipe",
        modeWeight: "Scale by Weight",
        modePan: "Scale Pan / Ring",
        selectRecipe: "Select Recipe",
        chooseRecipe: "Choose a recipe to scale",
        targetWeight: "Target Weight",
        baseDiameter: "Base diameter (cm)",
        targetDiameter: "Target diameter (cm)",
        customDiameter: "or enter custom (cm)",
        panMultiplierHint: (d1: number, d2: number, factor: number) =>
          `Pan ${d1} cm → ${d2} cm · factor (${d2}/${d1})² = ${factor.toFixed(2)}x`,
        originalWeight: "Original:",
        targetWeightLabel: "Target:",
        scale: "Scale:",
        vegan: "Vegan",
        glutenFree: "Gluten-free",
        lactoseFree: "Lactose-free",
        missingConversionData: "Missing conversion data — using fallback calculations",
        additionalMissingData: (count: number) => `... and ${count} more`,
        scaledIngredients: "Scaled Ingredients & Sub-recipes",
        copy: "Copy",
        downloadPdf: "Download PDF",
        savePdf: "Save PDF",
        ingredient: "Ingredient / Sub-recipe",
        original: "Original",
        scaled: "Scaled",
        percentage: "Percentage",
        estimatedCost: "Ingredient cost:",
        unableToCalculate: "Unable to calculate scaling for this recipe.",
        unableToCalculateHint: "Please check the ingredient data or add a total yield weight to the recipe.",
        unknownIngredient: "Unknown ingredient",
        subrecipeTag: "Sub-recipe",
        portionsUnit: "portions",
        recipeClipboardLabel: "Recipe",
        targetWeightClipboardLabel: "Target Weight",
        originalWeightClipboardLabel: "Original Weight",
        scaleFactorClipboardLabel: "Scale Factor",
        scaledIngredientsClipboardLabel: "Scaled Ingredients",
        copiedTitle: "Copied to clipboard",
        copiedDescription: "Scaled recipe has been copied to your clipboard.",
        copyFailedTitle: "Copy Failed",
        copyFailedDescription: "Unable to copy the scaled recipe to your clipboard.",
        pdfDownloadedTitle: "PDF Downloaded",
        pdfDownloadedDescription: "The scaled recipe has been downloaded as a PDF file.",
        pdfReadyTitle: "PDF is ready",
        pdfReadyDescription: "Tap “Save PDF”, then choose “Save to Files”.",
        pdfSharedTitle: "PDF is ready",
        pdfSharedDescription: "Choose “Save to Files” or another app.",
        downloadFailedTitle: "Download Failed",
        downloadFailedDescription: "There was an error generating the PDF. Please try again.",
        scaledRecipe: "Scaled Recipe",
      };

  const { data: recipes = [] } = useQuery<RecipeWithDetails[]>({
    queryKey: ["/api/recipes"],
  });

  const { data: ingredients = [] } = useQuery<Ingredient[]>({
    queryKey: ["/api/ingredients"],
  });

  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  const selectedRecipe = selectedRecipeId ? recipes.find((r) => r.id === selectedRecipeId) || null : null;

  const baseInputValue = baseInput ?? (selectedRecipe?.servings ? String(selectedRecipe.servings) : "");
  const servings = scaleMode === 'portions' ? portionScale(baseInputValue,targetInput) : null;
  const portionFactor = servings?.factor;
  const quantityText = servings ? portionQuantity : formatQuantity;
  // Calculate original weight, scale factor, and scaled ingredients + subrecipes
  const {
    originalWeight,
    computedTargetGrams,
    scaleFactor,
    scaledIngredients,
    missingData,
    canScale,
  } = useMemo(() => {
    if (!selectedRecipe || (scaleMode === "portions" && !portionFactor)) {
      return {
        originalWeight: 0,
        computedTargetGrams: 0,
        scaleFactor: 0,
        scaledIngredients: [] as ScaledIngredient[],
        missingData: [] as string[],
        canScale: false,
      };
    }

    const weightResult = calculateRecipeWeight(
      selectedRecipe.recipeIngredients,
      ingredients,
      selectedRecipe.totalYieldGrams || undefined,
    );
    const totalBaseWeight = getRecipeBaseWeightGrams(selectedRecipe, recipeMap) || weightResult.totalGrams;

    let factor = 0;
    let effectiveTargetGrams = 0;

    if (scaleMode === 'portions') {
      factor = portionFactor!;
      effectiveTargetGrams = totalBaseWeight * factor;
    } else if (scaleMode === "pan") {
      const d1 = parseFloat(baseDiameter);
      const d2 = parseFloat(targetDiameter);
      factor = calculatePanScaleFactor(d1, d2);
      effectiveTargetGrams = totalBaseWeight * factor;
      if (factor <= 0) {
        return {
          originalWeight: totalBaseWeight,
          computedTargetGrams: 0,
          scaleFactor: 0,
          scaledIngredients: [] as ScaledIngredient[],
          missingData: weightResult.missingData,
          canScale: false,
        };
      }
    } else {
      if (!targetWeight) {
        return {
          originalWeight: totalBaseWeight,
          computedTargetGrams: 0,
          scaleFactor: 0,
          scaledIngredients: [] as ScaledIngredient[],
          missingData: weightResult.missingData,
          canScale: false,
        };
      }
      const targetGrams = targetUnit === "kg" ? parseFloat(targetWeight) * 1000 : parseFloat(targetWeight);
      if (isNaN(targetGrams) || targetGrams <= 0 || totalBaseWeight <= 0) {
        return {
          originalWeight: totalBaseWeight,
          computedTargetGrams: 0,
          scaleFactor: 0,
          scaledIngredients: [] as ScaledIngredient[],
          missingData: weightResult.missingData,
          canScale: false,
        };
      }
      factor = targetGrams / totalBaseWeight;
      effectiveTargetGrams = targetGrams;
    }

    const scaledDirect: ScaledIngredient[] = selectedRecipe.recipeIngredients.map((ri) => {
      const ingredient = ingredients.find((ing) => ing.id === ri.ingredientId) ?? ri.ingredient;
      const originalQty = parseFloat(ri.quantity.toString());
      const scaledQty = portionFactor ? originalQty * factor : scaleQuantity(originalQty, ri.unit, factor);

      const weightGrams = convertIngredientToGrams(scaledQty, ri.unit, ingredient ?? ri.ingredient);

      return {
        ingredientId: ri.ingredientId,
        ingredientName: ingredient?.name || messages.unknownIngredient,
        originalQuantity: originalQty,
        originalUnit: ri.unit,
        scaledQuantity: scaledQty,
        scaledUnit: ri.unit,
        weightGrams,
        lineCost: ingredient?.costPerUnit ? ingredientCost(scaledQty, ri.unit, ingredient) : undefined,
      };
    });

    const scaledSubs: ScaledIngredient[] = (selectedRecipe.recipeSubrecipes || []).map((sr) => {
      const child = recipeMap.get(sr.childRecipeId) ?? (sr.childRecipe as RecipeWithDetails | undefined);
      const originalQty = parseFloat(sr.quantity.toString());
      const unit = sr.unit || "g";
      const scaledQty = portionFactor ? originalQty * factor : scaleQuantity(originalQty, unit === "portions" ? "pcs" : unit, factor);

      const childMetrics = child ? calculateRecipeMetrics(child, recipeMap) : undefined;
      const weightGrams = unit === "portions"
        ? scaledQty * (childMetrics?.totalWeightGrams ?? 0)
        : convertIngredientToGrams(scaledQty, unit);

      return {
        ingredientId: `sub:${sr.id}`,
        ingredientName: child?.name || sr.childRecipe?.name || messages.unknownIngredient,
        originalQuantity: originalQty,
        originalUnit: unit,
        scaledQuantity: scaledQty,
        scaledUnit: unit,
        isSubrecipe: true,
        weightGrams,
        lineCost: childMetrics ? childMetrics.costPerKg * (weightGrams / 1000) : undefined,
      };
    });

    return {
      originalWeight: totalBaseWeight,
      computedTargetGrams: effectiveTargetGrams,
      scaleFactor: factor,
      scaledIngredients: [...scaledDirect, ...scaledSubs],
      missingData: weightResult.missingData,
      canScale: scaledDirect.length > 0 || scaledSubs.length > 0,
    };
  }, [
    selectedRecipe,
    ingredients,
    recipeMap,
    scaleMode,
    portionFactor,
    targetWeight,
    targetUnit,
    baseDiameter,
    targetDiameter,
    messages.unknownIngredient,
  ]);

  const baseMetrics = useMemo(
    () => (selectedRecipe ? calculateRecipeMetrics(selectedRecipe, recipeMap) : null),
    [selectedRecipe, recipeMap],
  );
  const totalCost = canScale && baseMetrics && scaleFactor > 0 ? baseMetrics.totalCost * scaleFactor : 0;

  const [pricingOverride, setPricingOverride] = useState<string>();
  useEffect(() => setPricingOverride(undefined), [selectedRecipeId, scaleMode, scaleFactor, open]);
  const pricedPortions = servings?.to ?? batchPortions(selectedRecipe?.servings, scaleFactor, pricingOverride);
  const yieldGrams = Number(selectedRecipe?.totalYieldGrams || 0) * scaleFactor;
  const portionSummary = servings ? [
    `${isPolish ? 'Porcje' : 'Portions'}: ${servings.from} → ${servings.to}`,
    `${messages.estimatedCost} ${totalCost.toFixed(2)} PLN · ${(totalCost/servings.to).toFixed(2)} PLN / ${isPolish?'porcję':'portion'}`,
    ...(yieldGrams > 0 ? [`${isPolish?'Wydajność':'Yield'}: ${portionQuantity(yieldGrams)} g`] : []),
  ] : [];
  const displayUnit = (unit: string) => (unit === "portions" ? messages.portionsUnit : unit);

  const handleCopyToClipboard = () => {
    if (!selectedRecipe || !canScale) return;

    const headerLines = [
      `${messages.recipeClipboardLabel}: ${selectedRecipe.name}`,
      ...portionSummary,
      servings ? `${messages.targetWeightClipboardLabel}: ${portionQuantity(computedTargetGrams)} g` : scaleMode === "pan"
        ? messages.panMultiplierHint(parseFloat(baseDiameter), parseFloat(targetDiameter), scaleFactor)
        : `${messages.targetWeightClipboardLabel}: ${targetWeight}${targetUnit}`,
      `${messages.originalWeightClipboardLabel}: ${Math.round(originalWeight)}g`,
      `${messages.scaleFactorClipboardLabel}: ${scaleFactor.toFixed(3)}x`,
      "",
      `${messages.scaledIngredientsClipboardLabel}:`,
      ...scaledIngredients.map(
        (si) =>
          `• ${quantityText(si.scaledQuantity, si.scaledUnit)} ${displayUnit(si.scaledUnit)} ${si.ingredientName}${si.isSubrecipe ? ` (${messages.subrecipeTag})` : ""}`,
      ),
    ];

    navigator.clipboard
      .writeText(headerLines.join("\n"))
      .then(() => {
        toast({
          title: messages.copiedTitle,
          description: messages.copiedDescription,
        });
      })
      .catch(() => {
        toast({
          title: messages.copyFailedTitle,
          description: messages.copyFailedDescription,
          variant: "destructive",
        });
      });
  };

  // Calculate percentages based on total scaled weight
  const ingredientsWithPercentages = useMemo(() => {
    if (!canScale || scaledIngredients.length === 0) return [];

    const totalScaledWeight = scaledIngredients.reduce((sum, si) => sum + si.weightGrams, 0);

    return scaledIngredients.map((si) => ({
      ...si,
      percentage: totalScaledWeight > 0 ? (si.weightGrams / totalScaledWeight) * 100 : 0,
    }));
  }, [scaledIngredients, canScale]);

  const documentTitle = selectedRecipe
    ? `${selectedRecipe.name} - ${messages.scaledRecipe} - ${BRANDING.productName}`
    : `${messages.scaledRecipe} - ${BRANDING.productName}`;
  const isIOSDevice =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

  useEffect(() => {
    setReadyPdfFile(null);
    setExportStatus("");
  }, [studio.data,user?.id,pricedPortions, selectedRecipe, baseInputValue, targetInput, selectedRecipeId, targetWeight, targetUnit, scaleMode, baseDiameter, targetDiameter]);

  const deliverPdf = async (pdf: jsPDF, fileName: string) => {
    const blob = pdf.output("blob");
    const file = new File([blob], fileName, { type: "application/pdf" });

    if (isIOSDevice) {
      setReadyPdfFile(file);
      toast({ title: messages.pdfReadyTitle, description: messages.pdfReadyDescription });
      setExportStatus(messages.pdfReadyDescription);
      return;
    }

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.rel = "noopener";
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);

    toast({
      title: messages.pdfDownloadedTitle,
      description: messages.pdfDownloadedDescription,
    });
    setExportStatus(messages.pdfDownloadedDescription);
  };

  const saveReadyPdf = () => {
    if (!readyPdfFile) return;

    const shareNavigator = navigator as unknown as {
      share?: (data?: ShareData) => Promise<void>;
      canShare?: (data?: ShareData) => boolean;
    };
    const shareData: ShareData = { files: [readyPdfFile], title: documentTitle };
    const canShareFile = Boolean(
      shareNavigator.share && (!shareNavigator.canShare || shareNavigator.canShare(shareData)),
    );

    if (canShareFile && shareNavigator.share) {
      shareNavigator
        .share(shareData)
        .then(() => {
          setExportStatus(messages.pdfSharedDescription);
          toast({ title: messages.pdfSharedTitle, description: messages.pdfSharedDescription });
        })
        .catch((error) => {
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            console.error("Error sharing PDF:", error);
            toast({
              title: messages.downloadFailedTitle,
              description: messages.downloadFailedDescription,
              variant: "destructive",
            });
          }
        });
      return;
    }

    const objectUrl = URL.createObjectURL(readyPdfFile);
    window.location.assign(objectUrl);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  };

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle,
    print: async (printIframe) => {
      setIsExporting(true);
      setExportStatus("");
      try {
        if (!printIframe.contentDocument) {
          throw new Error("Content document not available");
        }
        const printDocument = printIframe.contentDocument;
        const element = printDocument.querySelector<HTMLElement>(".pp-print");
        if (!element) {
          throw new Error("Printable recipe not available");
        }
        await printDocument.fonts.ready;
        await Promise.all(Array.from(element.querySelectorAll('img')).map(img=>img.decode()));

        // Keep long recipes sharp without exceeding the iOS Safari canvas limit (~16.7 MP).
        const maxScale = Math.sqrt(15_000_000 / (PRINT_WIDTH_PX * element.offsetHeight));
        const scale = isIOSDevice ? Math.min(2, maxScale) : 2;

        // Blocks that must not be cut in half by a page boundary.
        const elementTop = element.getBoundingClientRect().top;
        const blocks = Array.from(
          element.querySelectorAll<HTMLElement>(".pp-header, tr, .pp-step, .pp-allergens, .pp-kpis, .pp-section-title, .pp-footer"),
        ).map((block) => {
          const rect = block.getBoundingClientRect();
          // A section title stays with the first lines that follow it.
          const keepWithNext = block.classList.contains("pp-section-title") ? 64 : 0;
          return { top: (rect.top - elementTop) * scale, bottom: (rect.bottom - elementTop + keepWithNext) * scale };
        });

        const canvas = await html2canvas(element, {
          scale,
          windowWidth: PRINT_WIDTH_PX + 76,
          useCORS: true,
          allowTaint: false,
          backgroundColor: "#ffffff",
        });

        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: "a4",
        });

        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const margin = 10;
        const availableWidth = pdfWidth - margin * 2;
        const availableHeight = pdfHeight - margin * 2;
        const canvasPixelsPerPage = Math.floor((availableHeight * canvas.width) / availableWidth);

        const findPageEnd = (start: number) => {
          const limit = start + canvasPixelsPerPage;
          if (limit >= canvas.height) return canvas.height;
          let end = limit;
          for (let i = blocks.length - 1; i >= 0; i--) {
            if (blocks[i].top < end - 2 && blocks[i].bottom > end + 2) end = Math.floor(blocks[i].top);
          }
          return end > start ? end : limit;
        };

        for (let sourceY = 0, pageEnd = 0; sourceY < canvas.height; sourceY = pageEnd) {
          pageEnd = findPageEnd(sourceY);
          const sliceHeight = pageEnd - sourceY;
          const pageCanvas = document.createElement("canvas");
          pageCanvas.width = canvas.width;
          pageCanvas.height = sliceHeight;
          const context = pageCanvas.getContext("2d");
          if (!context) {
            throw new Error("Unable to create PDF page");
          }
          context.drawImage(canvas, 0, sourceY, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);

          if (sourceY > 0) pdf.addPage();
          pdf.addImage(
            pageCanvas.toDataURL("image/jpeg", 0.92),
            "JPEG",
            margin,
            margin,
            availableWidth,
            (sliceHeight * availableWidth) / canvas.width,
            undefined,
            "FAST",
          );
          pageCanvas.width = 1;
          pageCanvas.height = 1;
        }

        const fileName = `${documentTitle.replace(/[^a-z0-9]+/gi, "_")}.pdf`;
        await deliverPdf(pdf, fileName);
      } catch (error) {
        console.error("Error generating PDF:", error);
        toast({
          title: messages.downloadFailedTitle,
          description: messages.downloadFailedDescription,
          variant: "destructive",
        });
        setExportStatus(messages.downloadFailedDescription);
      } finally {
        setIsExporting(false);
      }
    },
  });

  const handlePdfExport = () => {
    if (readyPdfFile) {
      saveReadyPdf();
      return;
    }
    handlePrint();
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={value=>{
        setOpen(value);
        if(!value){setBaseInput(undefined);setTargetInput('');}
      }}
      title={messages.dialogTitle}
      description={messages.dialogDescription}
      className="sm:max-w-2xl max-h-[90vh] overflow-y-auto"
      testId="dialog-recipe-scale"
      trigger={
        trigger || (
          <Button variant="outline" className="w-full sm:w-auto" data-testid="button-recipe-scale">
            <Calculator size={16} className="mr-2" />
            {messages.scaleRecipe}
          </Button>
        )
      }
    >
      <div className="space-y-6">
        {/* Recipe Selection */}
        <div>
          <Label htmlFor="recipe-select">{messages.selectRecipe}</Label>
          <Select
            value={selectedRecipeId}
            onValueChange={id=>{setSelectedRecipeId(id);setBaseInput(undefined);setTargetInput("");}}
            data-testid="select-recipe-for-scaling"
          >
            <SelectTrigger className="mt-1">
              <SelectValue placeholder={messages.chooseRecipe} />
            </SelectTrigger>
            <SelectContent>
              {recipes.map((r) => (
                <SelectItem key={r.id} value={r.id}>
                  {r.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>


        <Tabs value={scaleMode} onValueChange={(v) => setScaleMode(v as "weight" | "pan" | "portions")}>
          <TabsList className="grid w-full grid-cols-3 h-auto">
            <TabsTrigger value="weight" data-testid="tab-scale-weight">
              <Calculator size={14} className="mr-1.5" />
              <span className="hidden sm:inline">{messages.modeWeight}</span><span className="sm:hidden">{isPolish?'Waga':'Weight'}</span>
            </TabsTrigger>
            <TabsTrigger value="pan" data-testid="tab-scale-pan">
              <CircleDot size={14} className="mr-1.5" />
              <span className="hidden sm:inline">{messages.modePan}</span><span className="sm:hidden">{isPolish?'Rant':'Pan'}</span>
            </TabsTrigger>
            <TabsTrigger value="portions" data-testid="tab-scale-portions">{isPolish?'Porcje':'Portions'}</TabsTrigger>
          </TabsList>
          <TabsContent value="portions" className="pt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium">{isPolish?'Porcje bazowe':'Base portions'}
                <Input className="mt-1 text-base h-11" inputMode="numeric" maxLength={7} value={baseInputValue} disabled={!selectedRecipe} onChange={e=>setBaseInput(e.target.value)} data-testid="scale-base-portions"/>
              </label>
              <label className="text-sm font-medium">{isPolish?'Porcje docelowe':'Target portions'}
                <Input className="mt-1 text-base h-11" inputMode="numeric" maxLength={7} value={targetInput} disabled={!selectedRecipe} onChange={e=>setTargetInput(e.target.value)} data-testid="scale-target-portions"/>
              </label>
            </div>
            <p className="text-sm text-muted-foreground">{!selectedRecipe?messages.chooseRecipe:!servings?(isPolish?'Podaj obie liczby porcji jako liczby całkowite od 1 do 1 000 000. Przepis pozostanie bez zmian.':'Enter both counts as whole numbers from 1 to 1,000,000. The recipe will not change.'):(isPolish?'Przeliczenie nie zmienia zapisanej receptury.':'Scaling leaves the original recipe unchanged.')}</p>
            {canScale&&<div aria-live="polite" className="bg-muted rounded-xl p-3 text-sm space-y-1 tabular-nums font-semibold">{portionSummary.map(row=><p key={row}>{row}</p>)}</div>}
          </TabsContent>

          <TabsContent value="weight" className="pt-3">
            <Label htmlFor="target-weight">{messages.targetWeight}</Label>
            <div className="flex space-x-2 mt-1">
              <Input
                id="target-weight"
                type="number"
                step="0.1"
                value={targetWeight}
                onChange={(e) => setTargetWeight(e.target.value)}
                placeholder="500"
                data-testid="input-target-weight"
              />
              <Select value={targetUnit} onValueChange={setTargetUnit} data-testid="select-target-unit">
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="g">g</SelectItem>
                  <SelectItem value="kg">kg</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </TabsContent>

          <TabsContent value="pan" className="pt-3 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="base-diameter">{messages.baseDiameter}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_DIAMETERS.map((d) => (
                    <Button
                      key={`base-${d}`}
                      type="button"
                      size="sm"
                      variant={baseDiameter === String(d) ? "default" : "outline"}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => setBaseDiameter(String(d))}
                    >
                      {d} cm
                    </Button>
                  ))}
                </div>
                <Input
                  id="base-diameter"
                  type="number"
                  min="1"
                  step="0.5"
                  value={baseDiameter}
                  onChange={(e) => setBaseDiameter(e.target.value)}
                  placeholder={messages.customDiameter}
                  data-testid="input-base-diameter"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="target-diameter">{messages.targetDiameter}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_DIAMETERS.map((d) => (
                    <Button
                      key={`target-${d}`}
                      type="button"
                      size="sm"
                      variant={targetDiameter === String(d) ? "default" : "outline"}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => setTargetDiameter(String(d))}
                    >
                      {d} cm
                    </Button>
                  ))}
                </div>
                <Input
                  id="target-diameter"
                  type="number"
                  min="1"
                  step="0.5"
                  value={targetDiameter}
                  onChange={(e) => setTargetDiameter(e.target.value)}
                  placeholder={messages.customDiameter}
                  data-testid="input-target-diameter"
                />
              </div>
            </div>

            {parseFloat(baseDiameter) > 0 && parseFloat(targetDiameter) > 0 && (
              <div className="rounded-lg bg-secondary/10 border border-secondary/30 px-3 py-2 text-sm text-foreground font-medium" data-testid="pan-multiplier-summary">
                {messages.panMultiplierHint(
                  parseFloat(baseDiameter),
                  parseFloat(targetDiameter),
                  calculatePanScaleFactor(parseFloat(baseDiameter), parseFloat(targetDiameter)),
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>

        {/* Recipe Info */}
        {selectedRecipe && (
          <div className="bg-muted/50 p-4 rounded-lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{selectedRecipe.name}</h3>
                {selectedRecipe.description && (
                  <p className="text-sm text-muted-foreground mt-1">{selectedRecipe.description}</p>
                )}
                <div className="flex flex-wrap gap-2 mt-2">
                  {selectedRecipe.isVegan && <Badge variant="diet">{messages.vegan}</Badge>}
                  {selectedRecipe.isGlutenFree && <Badge variant="diet">{messages.glutenFree}</Badge>}
                  {selectedRecipe.isLactoseFree && <Badge variant="diet">{messages.lactoseFree}</Badge>}
                </div>
              </div>
              {canScale && (
                <div className="text-right text-sm flex-shrink-0">
                  <div>
                    {messages.originalWeight} <strong>{Math.round(originalWeight)}g</strong>
                  </div>
                  {computedTargetGrams > 0 && (
                    <div>
                      {messages.targetWeightLabel} <strong>{Math.round(computedTargetGrams)}g</strong>
                    </div>
                  )}
                  <div className="text-primary">
                    {messages.scale} <strong>{scaleFactor.toFixed(2)}x</strong>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Missing Data Warnings */}
        {missingData.length > 0 && (
          <div className="bg-warning-soft border border-warning/20 p-3 rounded-lg">
            <div className="flex items-start space-x-2">
              <AlertTriangle className="text-warning mt-0.5" size={16} />
              <div>
                <p className="text-sm font-medium text-warning">
                  {messages.missingConversionData}
                </p>
                <ul className="text-xs text-warning mt-1 ml-2">
                  {missingData.slice(0, 3).map((item, index) => (
                    <li key={index}>• {item}</li>
                  ))}
                  {missingData.length > 3 && <li>• {messages.additionalMissingData(missingData.length - 3)}</li>}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Scaled Ingredients Table */}
        {canScale && scaledIngredients.length > 0 && (
          <div className="space-y-4">
            <div>
              <div className="flex flex-wrap gap-2 items-center justify-between mb-3">
                <h4 className="font-semibold">{messages.scaledIngredients}</h4>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopyToClipboard}
                    data-testid="button-copy-scaled-recipe"
                  >
                    <Copy size={14} className="mr-1" />
                    {messages.copy}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handlePdfExport}
                    disabled={isExporting||studio.isFetching||studio.isError}
                    data-testid="button-print-scaled-recipe"
                  >
                    <FileText size={14} className="mr-1" />
                    {isExporting
                      ? `${messages.downloadPdf}…`
                      : readyPdfFile
                        ? messages.savePdf
                        : messages.downloadPdf}
                  </Button>
                </div>
              </div>
              {studio.isError&&<Button variant="outline" onClick={()=>studio.refetch()}>{isPolish?"Nie wczytano pracowni. Ponów":"Studio unavailable. Retry"}</Button>}
              {exportStatus && (
                <p className="mb-3 text-xs text-muted-foreground" role="status" data-testid="pdf-export-status">
                  {exportStatus}
                </p>
              )}

              <div className="border rounded-lg overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left p-3">{messages.ingredient}</th>
                      <th className="text-right p-3">{messages.original}</th>
                      <th className="text-right p-3">{messages.scaled}</th>
                      <th className="text-right p-3">{messages.percentage}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ingredientsWithPercentages.map((si, index) => (
                      <tr key={si.ingredientId} className={index % 2 === 0 ? "bg-background" : "bg-muted/25"}>
                        <td className="p-3 font-medium">
                          <span className="inline-flex items-center gap-1.5">
                            {si.isSubrecipe && <Layers size={13} className="text-secondary flex-shrink-0" />}
                            {si.ingredientName}
                          </span>
                        </td>
                        <td className="p-3 text-right tabular-nums text-muted-foreground">
                          {quantityText(si.originalQuantity, si.originalUnit)} {displayUnit(si.originalUnit)}
                        </td>
                        <td className="p-3 text-right tabular-nums font-medium">
                          {quantityText(si.scaledQuantity, si.scaledUnit)} {displayUnit(si.scaledUnit)}
                        </td>
                        <td className="p-3 text-right tabular-nums font-medium text-secondary" data-testid={`percentage-${index}`}>
                          {si.percentage.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalCost > 0 && (
                <div className="mt-3 text-right text-sm">
                  <span className="text-muted-foreground">{messages.estimatedCost} </span>
                  <span className="tabular-nums font-semibold">{totalCost.toFixed(2)} PLN</span>
                </div>
              )}
            </div>

            {/* Food Cost & VAT Pricing Calculator for Scaled Recipe */}
            <RecipePricingSection
              recipeId={selectedRecipeId}
              key={selectedRecipeId}
              scaledPortions={pricedPortions}
              manualValue={pricingOverride}
              onPortionsChange={servings ? undefined : setPricingOverride}
              totalCost={totalCost}
            />
          </div>
        )}

        {/* No recipe selected or scaling not possible */}
        {(!selectedRecipe || !canScale) && selectedRecipeId && (scaleMode === "weight" ? targetWeight : scaleMode!=="portions" || !!servings) && (
          <div className="text-center py-8 text-muted-foreground">
            <Calculator className="mx-auto mb-2" size={48} />
            <p>{messages.unableToCalculate}</p>
            <p className="text-sm">{messages.unableToCalculateHint}</p>
          </div>
        )}
      </div>

      {/* Hidden printable component */}
      {canScale && selectedRecipe && baseMetrics && (
        <div style={{ display: "none" }}>
          <PrintableRecipe
            ref={printRef}
            recipe={selectedRecipe}
            studio={studio.data}
            author={author}
            language={language}
            scaledIngredients={scaledIngredients}
            targetPortions={pricedPortions}
            preciseQuantities={!!servings}
            scaleFactor={scaleFactor}
            totalCost={totalCost}
            allergens={baseMetrics.allergens}
            isVegan={Boolean(selectedRecipe.isVegan) && baseMetrics.isVegan}
            isGlutenFree={Boolean(selectedRecipe.isGlutenFree) && baseMetrics.isGlutenFree}
            isLactoseFree={Boolean(selectedRecipe.isLactoseFree) && baseMetrics.isLactoseFree}
          />
        </div>
      )}
    </ResponsiveDialog>
  );
}
