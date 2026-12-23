import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Sparkles, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import IngredientCategoryDialog from "./ingredient-category-dialog";
import { useI18n } from "@/i18n";
import type { InsertIngredient, IngredientCategory, IngredientWithStock } from "@shared/schema";
import type { IngredientSuggestion } from "@shared/ingredient-similarity";

const POLISH_ALLERGENS = [
  "Gluten",
  "Skorupiaki",
  "Jaja",
  "Ryby",
  "Orzeszki ziemne",
  "Soja",
  "Mleko",
  "Orzechy",
  "Seler",
  "Gorczyca",
  "Sezam",
  "Dwutlenek siarki",
  "Łubin",
  "Mięczaki"
];

interface AddIngredientDialogProps {
  trigger?: React.ReactNode;
  ingredient?: IngredientWithStock; // For editing existing ingredient
  mode?: "add" | "edit";
  onUseExisting?: (ingredient: IngredientSuggestion) => void;
}

export default function AddIngredientDialog({ trigger, ingredient, mode = "add", onUseExisting }: AddIngredientDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [costPerUnit, setCostPerUnit] = useState("");
  const [supplier, setSupplier] = useState("");
  const [currentStock, setCurrentStock] = useState("");
  const [minimumStock, setMinimumStock] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [isVegan, setIsVegan] = useState(false);
  const [isGlutenFree, setIsGlutenFree] = useState(false);
  const [isLactoseFree, setIsLactoseFree] = useState(false);
  // Recipe scaling metadata (optional)
  const [densityGPerMl, setDensityGPerMl] = useState("");
  const [weightPerPieceG, setWeightPerPieceG] = useState("");
  // Nutritional values per 100g
  const [caloriesPer100g, setCaloriesPer100g] = useState("");
  const [proteinPer100g, setProteinPer100g] = useState("");
  const [fatPer100g, setFatPer100g] = useState("");
  const [carbsPer100g, setCarbsPer100g] = useState("");
  const [fiberPer100g, setFiberPer100g] = useState("");
  const { toast } = useToast();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const unit = mode === "edit" && ingredient ? ingredient.unit : "kg";
  const similarityInput = JSON.stringify({
    name: name.trim(), unit, supplier: supplier.trim(),
    ...(mode === "edit" && ingredient ? { excludeId: ingredient.id } : {}),
  });
  const [debouncedInput, setDebouncedInput] = useState(similarityInput);
  const [acknowledgedInput, setAcknowledgedInput] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  useEffect(() => {
    const timeout = setTimeout(() => setDebouncedInput(similarityInput), 300);
    return () => clearTimeout(timeout);
  }, [similarityInput]);
  useEffect(() => {
    setAcknowledgedInput(null);
  }, [similarityInput, open]);

  const suggestionOptions = (input: string) => ({
    queryKey: ["/api/ingredients/similar", input],
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<IngredientSuggestion[]> => {
      const params = new URLSearchParams(JSON.parse(input));
      const response = await fetch(`/api/ingredients/similar?${params}`, { credentials: "include", signal });
      if (!response.ok) throw new Error("Similarity lookup failed");
      return response.json();
    },
    staleTime: 0,
  });
  const suggestionsQuery = useQuery({
    ...suggestionOptions(debouncedInput),
    enabled: open && JSON.parse(debouncedInput).name.length >= 2 && debouncedInput === similarityInput,
  });
  const suggestions = debouncedInput === similarityInput ? suggestionsQuery.data || [] : [];

  const { data: categories = [] } = useQuery<IngredientCategory[]>({
    queryKey: ["/api/ingredient-categories"],
  });

  const [isAILoading, setIsAILoading] = useState(false);

  const handleAIFill = async () => {
    if (!name.trim()) {
      toast({
        title: t("ingredientForm.enterName"),
        description: t("ingredientForm.enterNameDescription"),
        variant: "destructive",
      });
      return;
    }

    setIsAILoading(true);
    try {
      const response = await apiRequest("POST", "/api/ai/ingredient-info", { name: name.trim() });
      const data = await response.json();
      
      if (data.pricePerKg) {
        setCostPerUnit(String(data.pricePerKg));
      }
      if (data.allergens && Array.isArray(data.allergens)) {
        setAllergens(data.allergens);
      }
      if (typeof data.isVegan === 'boolean') {
        setIsVegan(data.isVegan);
      }
      if (typeof data.isGlutenFree === 'boolean') {
        setIsGlutenFree(data.isGlutenFree);
      }
      if (typeof data.isLactoseFree === 'boolean') {
        setIsLactoseFree(data.isLactoseFree);
      }
      if (data.densityGPerMl) {
        setDensityGPerMl(String(data.densityGPerMl));
      }
      if (data.supplier) {
        setSupplier(data.supplier);
      }
      if (data.name && data.name !== name) {
        setName(data.name);
      }
      // Nutritional values
      if (data.caloriesPer100g) {
        setCaloriesPer100g(String(data.caloriesPer100g));
      }
      if (data.proteinPer100g) {
        setProteinPer100g(String(data.proteinPer100g));
      }
      if (data.fatPer100g) {
        setFatPer100g(String(data.fatPer100g));
      }
      if (data.carbsPer100g) {
        setCarbsPer100g(String(data.carbsPer100g));
      }
      if (data.fiberPer100g) {
        setFiberPer100g(String(data.fiberPer100g));
      }

      toast({
        title: t("ingredientForm.aiFilled"),
        description: t("ingredientForm.aiFound", { name: data.name || name }),
      });
    } catch (error) {
      toast({
        title: t("ingredients.aiError"),
        description: t("ingredientForm.aiFailed"),
        variant: "destructive",
      });
    } finally {
      setIsAILoading(false);
    }
  };

  // Initialize form with ingredient data when editing
  useEffect(() => {
    if (ingredient && mode === "edit") {
      setName(ingredient.name);
      setCategoryId(ingredient.categoryId || "none");
      setCostPerUnit(ingredient.costPerUnit);
      setSupplier(ingredient.supplier || "");
      setCurrentStock(ingredient.currentStock || "0");
      setMinimumStock(ingredient.minimumStock || "0");
      setExpiryDate(ingredient.expiryDate ? new Date(ingredient.expiryDate).toISOString().split('T')[0] : "");
      setAllergens(ingredient.allergens || []);
      setIsVegan(ingredient.isVegan || false);
      setIsGlutenFree(ingredient.isGlutenFree || false);
      setIsLactoseFree(ingredient.isLactoseFree || false);
      setDensityGPerMl(ingredient.densityGPerMl || "");
      setWeightPerPieceG(ingredient.weightPerPieceG || "");
      setCaloriesPer100g(ingredient.caloriesPer100g || "");
      setProteinPer100g(ingredient.proteinPer100g || "");
      setFatPer100g(ingredient.fatPer100g || "");
      setCarbsPer100g(ingredient.carbsPer100g || "");
      setFiberPer100g(ingredient.fiberPer100g || "");
    } else if (mode === "add") {
      resetForm();
    }
  }, [ingredient, mode, open]);

  const createIngredient = useMutation({
    mutationFn: async (ingredientData: InsertIngredient) => {
      if (mode === "edit" && ingredient) {
        const response = await apiRequest("PUT", `/api/ingredients/${ingredient.id}`, ingredientData);
        return response.json();
      } else {
        const response = await apiRequest("POST", "/api/ingredients", ingredientData);
        return response.json();
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ingredients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/ingredients/similar"] });
      setOpen(false);
      resetForm();
      toast({
        title: mode === "edit" ? t("ingredientForm.updated") : t("ingredientForm.created"),
        description: mode === "edit" 
          ? t("ingredientForm.updatedDescription")
          : t("ingredientForm.createdDescription"),
      });
    },
    onError: () => {
      toast({
        title: t("common.error"),
        description: mode === "edit" ? t("ingredientForm.updateFailed") : t("ingredientForm.createFailed"),
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setName("");
    setCategoryId("");
    setCostPerUnit("");
    setSupplier("");
    setCurrentStock("");
    setMinimumStock("");
    setExpiryDate("");
    setAllergens([]);
    setIsVegan(false);
    setIsGlutenFree(false);
    setIsLactoseFree(false);
    setDensityGPerMl("");
    setWeightPerPieceG("");
    setCaloriesPer100g("");
    setProteinPer100g("");
    setFatPer100g("");
    setCarbsPer100g("");
    setFiberPer100g("");
  };

  const toggleAllergen = (allergen: string) => {
    setAllergens(prev => 
      prev.includes(allergen) 
        ? prev.filter(a => a !== allergen)
        : [...prev, allergen]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !costPerUnit.trim() || isChecking || createIngredient.isPending) return;
    // Always check the current values, even when the user submits before debounce.
    if (name.trim().length >= 2) {
      setIsChecking(true);
      try {
        const matches = await queryClient.fetchQuery(suggestionOptions(similarityInput));
        setDebouncedInput(similarityInput);
        if (matches.length && acknowledgedInput !== similarityInput) return;
      } catch {
        toast({ title: t("common.error"), description: t("ingredientSimilarity.failed"), variant: "destructive" });
        return;
      } finally {
        setIsChecking(false);
      }
    }
    
    createIngredient.mutate({
      name: name.trim(),
      categoryId: categoryId && categoryId !== "none" ? categoryId : undefined,
      unit,
      costPerUnit: costPerUnit,
      supplier: supplier.trim() || undefined,
      currentStock: currentStock || "0",
      minimumStock: minimumStock || "0",
      allergens: allergens,
      isVegan,
      isGlutenFree,
      isLactoseFree,
      // Recipe scaling metadata (optional)
      densityGPerMl: densityGPerMl ? densityGPerMl : undefined,
      weightPerPieceG: weightPerPieceG ? weightPerPieceG : undefined,
      // Nutritional values per 100g
      caloriesPer100g: caloriesPer100g ? caloriesPer100g : undefined,
      proteinPer100g: proteinPer100g ? proteinPer100g : undefined,
      fatPer100g: fatPer100g ? fatPer100g : undefined,
      carbsPer100g: carbsPer100g ? carbsPer100g : undefined,
      fiberPer100g: fiberPer100g ? fiberPer100g : undefined,
      expiryDate: expiryDate ? new Date(expiryDate) : undefined,
    });
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={setOpen}
      title={mode === "edit" ? t("ingredientForm.edit") : t("ingredientForm.add")}
      description={t("ingredientForm.dialogDescription")}
      className="sm:max-w-2xl max-h-[80vh] overflow-y-auto"
      testId="dialog-add-ingredient"
      trigger={trigger || (
        <Button data-testid="button-add-ingredient">
          <Plus size={16} className="mr-2" />
          {t("ingredients.add")}
        </Button>
      )}
      footer={
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" onClick={() => setOpen(false)} data-testid="button-cancel">
            {t("common.cancel")}
          </Button>
          <Button 
            type="submit" 
            form="ingredient-form"
            disabled={isChecking || createIngredient.isPending || !name.trim() || !costPerUnit.trim()}
            data-testid="button-save-ingredient"
          >
            {isChecking ? t("ingredientSimilarity.checking") : createIngredient.isPending
              ? (mode === "edit" ? t("common.saving") : t("ingredientForm.adding"))
              : (mode === "edit" ? t("ingredientForm.update") : t("ingredients.add"))
            }
          </Button>
        </div>
      }
    >
      <form id="ingredient-form" onSubmit={handleSubmit} className="space-y-3">
        <fieldset disabled={isChecking || createIngredient.isPending} className="space-y-3 min-w-0">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">{t("ingredientForm.name")}</Label>
              <div className="flex gap-2">
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("ingredients.namePlaceholder")}
                  required
                  data-testid="input-ingredient-name"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={handleAIFill}
                  disabled={isAILoading || !name.trim()}
                  title={t("ingredientForm.aiFill")}
                  data-testid="button-ai-fill"
                >
                  {isAILoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
            <div>
              <Label htmlFor="costPerUnit">{t("ingredientForm.pricePerKg")}</Label>
              <Input
                id="costPerUnit"
                type="number"
                step="0.01"
                value={costPerUnit}
                onChange={(e) => setCostPerUnit(e.target.value)}
                placeholder={t("ingredients.pricePlaceholder")}
                required
                data-testid="input-price-per-kg"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="col-span-2">
              <Label htmlFor="category">{t("ingredients.category")}</Label>
              <div className="flex space-x-2">
                <Select value={categoryId} onValueChange={setCategoryId} data-testid="select-ingredient-category">
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder={t("ingredients.selectCategory")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("ingredientCategories.noCategory")}</SelectItem>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <IngredientCategoryDialog />
              </div>
            </div>
            <div>
              <Label htmlFor="supplier">{t("ingredients.supplier")}</Label>
              <Input
                id="supplier"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder={t("ingredientForm.supplierPlaceholder")}
                data-testid="input-supplier"
              />
            </div>
          </div>

          {open && name.trim().length >= 2 && (
            <div aria-live="polite">
              {(suggestionsQuery.isFetching || debouncedInput !== similarityInput) && (
                <p className="text-sm text-muted-foreground">{t("ingredientSimilarity.checking")}</p>
              )}
              {suggestionsQuery.isError && debouncedInput === similarityInput && (
                <p role="alert" className="text-sm text-destructive">{t("ingredientSimilarity.failed")}</p>
              )}
              {suggestions.length > 0 && (
                <section className="rounded-md border border-warning/20 bg-warning-soft p-3 space-y-3" data-testid="ingredient-suggestions">
                  <h3 className="font-medium">{t("ingredientSimilarity.title")}</h3>
                  <p className="text-sm">{t("ingredientSimilarity.description")}</p>
                  {suggestions.map(existing => (
                    <div key={existing.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                      <div className="min-w-0 break-words text-sm">
                        <p className="font-medium">{existing.name}</p>
                        <p>{t("ingredientSimilarity.unit")}: {existing.unit} · {t("ingredients.supplier")}: {existing.supplier || t("ingredientSimilarity.noSupplier")}</p>
                        <p className="text-muted-foreground">
                          {t(existing.sameUnit ? "ingredientSimilarity.sameUnit" : "ingredientSimilarity.differentUnit")}
                          {" · "}
                          {t(existing.sameSupplier ? "ingredientSimilarity.sameSupplier" : "ingredientSimilarity.differentSupplier")}
                        </p>
                      </div>
                      <Button type="button" variant="outline" disabled={isChecking || createIngredient.isPending}
                        data-testid={`use-existing-ingredient-${existing.id}`}
                        onClick={() => {
                          onUseExisting?.(existing);
                          setOpen(false);
                          toast({ title: t("ingredientSimilarity.selected"), description: t("ingredientSimilarity.selectedDescription", { name: existing.name }) });
                        }}>
                        {t("ingredientSimilarity.useExisting")}
                      </Button>
                    </div>
                  ))}
                  <div className="flex items-start gap-2">
                    <Checkbox id={`separate-ingredient-${ingredient?.id || "new"}`}
                      checked={acknowledgedInput === similarityInput}
                      onCheckedChange={checked => setAcknowledgedInput(checked === true ? similarityInput : null)}
                      data-testid="confirm-separate-ingredient" />
                    <Label htmlFor={`separate-ingredient-${ingredient?.id || "new"}`} className="text-sm leading-normal">
                      {t("ingredientSimilarity.saveSeparate")}
                    </Label>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Allergens & Dietary Properties */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
               <Label className="text-sm font-medium">{t("recipe.allergens")}</Label>
              <div className="grid grid-cols-2 gap-1 mt-2 max-h-32 overflow-y-auto">
                {POLISH_ALLERGENS.map((allergen) => (
                  <div key={allergen} className="flex items-center space-x-1">
                    <Checkbox 
                      id={`allergen-${allergen}`}
                      checked={allergens.includes(allergen)}
                      onCheckedChange={(checked) => {
                        if (checked === true) {
                          toggleAllergen(allergen);
                        } else {
                          toggleAllergen(allergen);
                        }
                      }}
                      data-testid={`checkbox-allergen-${allergen.toLowerCase()}`}
                    />
                    <Label htmlFor={`allergen-${allergen}`} className="text-xs font-normal">
                       {t(`allergens.${allergen}`)}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
            <div>
               <Label className="text-sm font-medium">{t("ingredientForm.dietaryProperties")}</Label>
              <div className="space-y-2 mt-2">
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="ingredient-vegan" 
                    checked={isVegan} 
                    onCheckedChange={(checked) => setIsVegan(checked === true)}
                    data-testid="checkbox-ingredient-vegan"
                  />
                   <Label htmlFor="ingredient-vegan" className="text-sm font-normal">{t("recipe.vegan")}</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="ingredient-glutenFree" 
                    checked={isGlutenFree} 
                    onCheckedChange={(checked) => setIsGlutenFree(checked === true)}
                    data-testid="checkbox-ingredient-gluten-free"
                  />
                   <Label htmlFor="ingredient-glutenFree" className="text-sm font-normal">{t("recipe.glutenFree")}</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="ingredient-lactoseFree" 
                    checked={isLactoseFree} 
                    onCheckedChange={(checked) => setIsLactoseFree(checked === true)}
                    data-testid="checkbox-ingredient-lactose-free"
                  />
                   <Label htmlFor="ingredient-lactoseFree" className="text-sm font-normal">{t("recipe.lactoseFree")}</Label>
                </div>
              </div>
            </div>
          </div>

          {/* Recipe Scaling Metadata (Optional) */}
          <div className="border-t pt-4">
             <Label className="text-sm font-medium mb-3 block">{t("ingredientForm.scalingParameters")}</Label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                 <Label htmlFor="densityGPerMl">{t("ingredientForm.density")}</Label>
                <Input
                  id="densityGPerMl"
                  type="number"
                  step="0.001"
                  value={densityGPerMl}
                  onChange={(e) => setDensityGPerMl(e.target.value)}
                   placeholder={t("ingredientForm.densityPlaceholder")}
                  data-testid="input-density-g-per-ml"
                />
                <p className="text-xs text-muted-foreground mt-1">
                   {t("ingredientForm.densityHelp")}
                </p>
              </div>
              <div>
                 <Label htmlFor="weightPerPieceG">{t("ingredientForm.pieceWeight")}</Label>
                <Input
                  id="weightPerPieceG"
                  type="number"
                  step="0.1"
                  value={weightPerPieceG}
                  onChange={(e) => setWeightPerPieceG(e.target.value)}
                   placeholder={t("ingredientForm.pieceWeightPlaceholder")}
                  data-testid="input-weight-per-piece-g"
                />
                <p className="text-xs text-muted-foreground mt-1">
                   {t("ingredientForm.pieceWeightHelp")}
                </p>
              </div>
            </div>
          </div>

          {/* Nutritional Values per 100g */}
          <div className="border-t pt-4">
             <Label className="text-sm font-medium mb-3 block">{t("ingredientForm.nutrition")}</Label>
            <div className="grid grid-cols-5 gap-2">
              <div>
                 <Label htmlFor="caloriesPer100g" className="text-xs">{t("ingredientForm.calories")}</Label>
                <Input
                  id="caloriesPer100g"
                  type="number"
                  step="0.1"
                  value={caloriesPer100g}
                  onChange={(e) => setCaloriesPer100g(e.target.value)}
                  placeholder="0"
                  data-testid="input-calories"
                />
              </div>
              <div>
                 <Label htmlFor="proteinPer100g" className="text-xs">{t("ingredientForm.protein")}</Label>
                <Input
                  id="proteinPer100g"
                  type="number"
                  step="0.1"
                  value={proteinPer100g}
                  onChange={(e) => setProteinPer100g(e.target.value)}
                  placeholder="0"
                  data-testid="input-protein"
                />
              </div>
              <div>
                 <Label htmlFor="fatPer100g" className="text-xs">{t("ingredientForm.fat")}</Label>
                <Input
                  id="fatPer100g"
                  type="number"
                  step="0.1"
                  value={fatPer100g}
                  onChange={(e) => setFatPer100g(e.target.value)}
                  placeholder="0"
                  data-testid="input-fat"
                />
              </div>
              <div>
                 <Label htmlFor="carbsPer100g" className="text-xs">{t("ingredientForm.carbs")}</Label>
                <Input
                  id="carbsPer100g"
                  type="number"
                  step="0.1"
                  value={carbsPer100g}
                  onChange={(e) => setCarbsPer100g(e.target.value)}
                  placeholder="0"
                  data-testid="input-carbs"
                />
              </div>
              <div>
                 <Label htmlFor="fiberPer100g" className="text-xs">{t("ingredientForm.fiber")}</Label>
                <Input
                  id="fiberPer100g"
                  type="number"
                  step="0.1"
                  value={fiberPer100g}
                  onChange={(e) => setFiberPer100g(e.target.value)}
                  placeholder="0"
                  data-testid="input-fiber"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="currentStock">{t("ingredientForm.currentStock")}</Label>
              <Input
                id="currentStock"
                type="number"
                step="0.1"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                placeholder="25.5"
                data-testid="input-current-stock"
              />
            </div>
            <div>
              <Label htmlFor="minimumStock">{t("ingredientForm.minimumStock")}</Label>
              <Input
                id="minimumStock"
                type="number"
                step="0.1"
                value={minimumStock}
                onChange={(e) => setMinimumStock(e.target.value)}
                placeholder="5.0"
                data-testid="input-minimum-stock"
              />
            </div>
            <div>
              <Label htmlFor="expiryDate">{t("ingredientForm.expiryDate")}</Label>
              <Input
                id="expiryDate"
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                data-testid="input-expiry-date"
              />
            </div>
          </div>

        </fieldset>
        </form>
    </ResponsiveDialog>
  );
}