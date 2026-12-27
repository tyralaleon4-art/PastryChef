import { portionCount } from "@shared/portions";
import { useRecipeDraft } from "@/hooks/use-recipe-draft";
import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Badge } from "@/components/ui/badge";
import { PhotoPanel } from "./photo-import";
import { Camera, Plus, Trash2, Calculator, Layers } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { allergenLabels } from "@/lib/allergens";
import { useI18n } from "@/i18n";
import RecipeCategoryDialog from "./recipe-category-dialog";
import { calculateRecipeMetrics, convertIngredientToKg, ingredientCost, isPiece, priceUnit } from "@shared/recipeMetrics";
import type { InsertRecipe, Category, Ingredient, RecipeWithDetails } from "@shared/schema";

interface AddRecipeDialogProps {
  trigger?: React.ReactNode;
  recipe?: RecipeWithDetails; // For editing existing recipe
  mode?: "add" | "edit";
}

interface RecipeIngredientItem {
  ingredientId: string;
  quantity: string;
  unit: string;
}

interface RecipeSubrecipeItem {
  childRecipeId: string;
  quantity: string;
  unit: string;
}

export default function AddRecipeDialog({ trigger, recipe, mode = "add" }: AddRecipeDialogProps) {
  const [open, setOpen] = useState(false);
  const [fromPhoto, setFromPhoto] = useState(false);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [isVegan, setIsVegan] = useState(false);
  const [isGlutenFree, setIsGlutenFree] = useState(false);
  const [isLactoseFree, setIsLactoseFree] = useState(false);
  // Recipe scaling metadata
  const [servings, setServings] = useState("");
  const invalidPortions = servings !== "" && !portionCount(servings);
  const [totalYieldGrams, setTotalYieldGrams] = useState("");
  const [instructions, setInstructions] = useState<string[]>([]);
  const [recipeIngredients, setRecipeIngredients] = useState<RecipeIngredientItem[]>([]);
  const [recipeSubrecipes, setRecipeSubrecipes] = useState<RecipeSubrecipeItem[]>([]);
  const { toast } = useToast();
  const { t, language } = useI18n();
  const isPl = language === "pl";
  const queryClient = useQueryClient();

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["/api/categories"],
  });

  const { data: ingredients = [] } = useQuery<Ingredient[]>({
    queryKey: ["/api/ingredients"],
  });

  const { data: allRecipes = [] } = useQuery<RecipeWithDetails[]>({
    queryKey: ["/api/recipes"],
  });

  const recipeMap = useMemo(() => new Map(allRecipes.map((r) => [r.id, r])), [allRecipes]);
  const availableSubrecipes = useMemo(
    () => allRecipes.filter((r) => r.id !== recipe?.id),
    [allRecipes, recipe?.id],
  );

  // Initialize form with recipe data when editing
  useEffect(() => {
    if (!open) return;
    if (recipe && mode === "edit") {
      setName(recipe.name);
      setDescription(recipe.description || "");
      setCategoryId(recipe.categoryId || "");
      setIsVegan(recipe.isVegan || false);
      setIsGlutenFree(recipe.isGlutenFree || false);
      setIsLactoseFree(recipe.isLactoseFree || false);
      setServings(recipe.servings ? String(recipe.servings) : "");
      setTotalYieldGrams(recipe.totalYieldGrams || "");
      setInstructions(recipe.instructions || []);
      setRecipeIngredients(
        recipe.recipeIngredients.map((ri) => ({
          ingredientId: ri.ingredientId,
          quantity: ri.quantity.toString(),
          unit: ri.unit,
        })),
      );
      setRecipeSubrecipes(
        (recipe.recipeSubrecipes || []).map((sr) => ({
          childRecipeId: sr.childRecipeId,
          quantity: sr.quantity.toString(),
          unit: sr.unit || "g",
        })),
      );
    } else if (mode === "add") {
      resetForm();
    }
  }, [open, recipe?.id, mode]);

  const draft = useRecipeDraft(open, recipe?.id || "new", {
    name,description,categoryId,totalYieldGrams,servings,isVegan,isGlutenFree,isLactoseFree,instructions,recipeIngredients,recipeSubrecipes,
  }, d => {
    setName(d.name); setDescription(d.description); setCategoryId(d.categoryId);
    setServings(d.servings ?? (recipe?.servings ? String(recipe.servings) : ""));
    setTotalYieldGrams(d.totalYieldGrams); setIsVegan(d.isVegan); setIsGlutenFree(d.isGlutenFree); setIsLactoseFree(d.isLactoseFree);
    setInstructions(d.instructions); setRecipeIngredients(d.recipeIngredients); setRecipeSubrecipes(d.recipeSubrecipes);
  }, isPl);

  // Calculate total cost, weight, percentages and detect allergens from ingredients + subrecipes
  const {
    totalCost,
    totalWeight,
    recipeDetails,
    subrecipeDetails,
    validDetails,
    detectedAllergens,
    isVeganCompatible,
    isGlutenFreeCompatible,
    isLactoseFreeCompatible,
  } = useMemo(() => {
    let cost = 0;
    let weight = 0; // Total weight in kg
    const allergenSet = new Set<string>();
    let vegan = true;
    let glutenFree = true;
    let lactoseFree = true;

    const details: Array<{
      id: string;
      name: string;
      quantity: number;
      unit: string;
      cost: number;
      weightInKg: number;
      percentage: number;
      isSubrecipe?: boolean;
    } | null> = [];

    const subDetails: Array<{
      id: string;
      name: string;
      quantity: number;
      unit: string;
      cost: number;
      weightInKg: number;
      percentage: number;
      isSubrecipe: true;
    } | null> = [];

    const validDetailsForBreakdown: Array<{
      id: string;
      name: string;
      quantity: number;
      unit: string;
      cost: number;
      weightInKg: number;
      percentage: number;
      isSubrecipe?: boolean;
    }> = [];

    recipeIngredients.forEach((ri, index) => {
      const ingredient = ingredients.find((ing) => ing.id === ri.ingredientId);
      if (ingredient && ri.quantity) {
        const quantity = Number(ri.quantity);
        const weightInKg = convertIngredientToKg(quantity, ri.unit, ingredient);
        const lineCost = ingredientCost(quantity, ri.unit, ingredient);

        cost += lineCost;
        weight += weightInKg;

        const detail = {
          id: ri.ingredientId,
          name: ingredient.name,
          quantity,
          unit: ri.unit,
          cost: lineCost,
          weightInKg,
          percentage: 0,
        };

        details[index] = detail;
        validDetailsForBreakdown.push(detail);

        if (ingredient.allergens && Array.isArray(ingredient.allergens)) {
          ingredient.allergens.forEach((allergen) => allergenSet.add(allergen));
        }

        if (!ingredient.isVegan) vegan = false;
        if (!ingredient.isGlutenFree) glutenFree = false;
        if (!ingredient.isLactoseFree) lactoseFree = false;
      } else {
        details[index] = null;
      }
    });

    recipeSubrecipes.forEach((sr, index) => {
      const child = recipeMap.get(sr.childRecipeId);
      if (child && sr.quantity && Number(sr.quantity) > 0) {
        const quantity = Number(sr.quantity);
        const childMetrics = calculateRecipeMetrics(child, recipeMap);
        const unit = (sr.unit || "g").toLowerCase();

        let weightInKg = 0;
        let fraction = 0;
        if (unit === "g") {
          weightInKg = quantity / 1000;
          fraction = childMetrics.totalWeightGrams > 0 ? quantity / childMetrics.totalWeightGrams : 0;
        } else if (unit === "kg") {
          weightInKg = quantity;
          fraction = childMetrics.totalWeightGrams > 0 ? (quantity * 1000) / childMetrics.totalWeightGrams : 0;
        } else {
          fraction = quantity;
          weightInKg = childMetrics.totalWeightKg * quantity;
        }

        const subCost = childMetrics.totalCost * fraction;
        cost += subCost;
        weight += weightInKg;

        const detail = {
          id: sr.childRecipeId,
          name: child.name,
          quantity,
          unit: sr.unit || "g",
          cost: subCost,
          weightInKg,
          percentage: 0,
          isSubrecipe: true as const,
        };
        subDetails[index] = detail;
        validDetailsForBreakdown.push(detail);

        childMetrics.allergens.forEach((a) => allergenSet.add(a));
        if (!childMetrics.isVegan) vegan = false;
        if (!childMetrics.isGlutenFree) glutenFree = false;
        if (!childMetrics.isLactoseFree) lactoseFree = false;
      } else {
        subDetails[index] = null;
      }
    });

    if (weight > 0) {
      details.forEach((d) => {
        if (d) d.percentage = (d.weightInKg / weight) * 100;
      });
      subDetails.forEach((d) => {
        if (d) d.percentage = (d.weightInKg / weight) * 100;
      });
      validDetailsForBreakdown.forEach((d) => {
        d.percentage = (d.weightInKg / weight) * 100;
      });
    }

    return {
      totalCost: cost,
      totalWeight: weight,
      recipeDetails: details,
      subrecipeDetails: subDetails,
      validDetails: validDetailsForBreakdown,
      detectedAllergens: Array.from(allergenSet),
      isVeganCompatible: vegan,
      isGlutenFreeCompatible: glutenFree,
      isLactoseFreeCompatible: lactoseFree,
    };
  }, [recipeIngredients, recipeSubrecipes, ingredients, recipeMap]);

  // Auto-set dietary flags based on ingredient & subrecipe compatibility
  useEffect(() => {
    if (recipeIngredients.length > 0 || recipeSubrecipes.length > 0) {
      setIsVegan(isVeganCompatible);
      setIsGlutenFree(isGlutenFreeCompatible);
      setIsLactoseFree(isLactoseFreeCompatible);
    }
  }, [isVeganCompatible, isGlutenFreeCompatible, isLactoseFreeCompatible, recipeIngredients.length, recipeSubrecipes.length]);

  const createRecipe = useMutation({
    mutationFn: async (
      recipeData: InsertRecipe & {
        recipeIngredients: RecipeIngredientItem[];
        recipeSubrecipes: RecipeSubrecipeItem[];
      },
    ) => {
      if (mode === "edit" && recipe) {
        const response = await apiRequest("PUT", `/api/recipes/${recipe.id}`, recipeData);
        return response.json();
      } else {
        const response = await apiRequest("POST", "/api/recipes", recipeData);
        return response.json();
      }
    },
    onSuccess: async () => {
      await draft.discard();
      queryClient.invalidateQueries({ queryKey: ["/api/recipes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/production-plans"] });
      setOpen(false);
      resetForm();
      toast({
        title: mode === "edit" ? t("recipeForm.updated") : t("recipeForm.created"),
        description: mode === "edit"
          ? t("recipeForm.updatedDescription")
          : t("recipeForm.createdDescription"),
      });
    },
    onError: (err: any) => {
      const msg = err?.message?.includes("Cykl") || err?.message?.includes("cycle")
        ? (isPl
            ? "Nie można zapisać: wybrany półprodukt tworzy pętlę z tym przepisem."
            : "Cannot save: selected sub-recipe creates a circular reference.")
        : mode === "edit"
          ? t("recipeForm.updateFailed")
          : t("recipeForm.createFailed");
      toast({
        title: t("common.error"),
        description: msg,
        variant: "destructive",
      });
    },
  });

  const resetForm = () => {
    setName("");
    setDescription("");
    setCategoryId("");
    setIsVegan(false);
    setIsGlutenFree(false);
    setIsLactoseFree(false);
    setServings("");
    setTotalYieldGrams("");
    setInstructions([]);
    setRecipeIngredients([]);
    setRecipeSubrecipes([]);
  };

  const addIngredient = () => {
    setRecipeIngredients([...recipeIngredients, { ingredientId: "", quantity: "", unit: "g" }]);
  };

  const updateIngredient = (index: number, field: keyof RecipeIngredientItem, value: string) => {
    // Piece-priced items (eggs, packaging) start in pieces.
    const piece = field === "ingredientId" && isPiece(ingredients.find((ing) => ing.id === value));
    setRecipeIngredients(recipeIngredients.map((item, i) => (i === index ? { ...item, [field]: value, ...(piece ? { unit: "pcs" } : {}) } : item)));
  };

  const removeIngredient = (index: number) => {
    setRecipeIngredients(recipeIngredients.filter((_, i) => i !== index));
  };

  const addSubrecipe = () => {
    setRecipeSubrecipes([...recipeSubrecipes, { childRecipeId: "", quantity: "", unit: "g" }]);
  };

  const updateSubrecipe = (index: number, field: keyof RecipeSubrecipeItem, value: string) => {
    setRecipeSubrecipes(recipeSubrecipes.map((item, i) => (i === index ? { ...item, [field]: value } : item)));
  };

  const removeSubrecipe = (index: number) => {
    setRecipeSubrecipes(recipeSubrecipes.filter((_, i) => i !== index));
  };

  const addInstruction = () => {
    setInstructions([...instructions, ""]);
  };

  const updateInstruction = (index: number, value: string) => {
    setInstructions(instructions.map((instruction, i) => (i === index ? value : instruction)));
  };

  const removeInstruction = (index: number) => {
    setInstructions(instructions.filter((_, i) => i !== index));
  };

  const hasValidComposition =
    recipeIngredients.some((ri) => ri.ingredientId && ri.quantity) ||
    recipeSubrecipes.some((sr) => sr.childRecipeId && sr.quantity);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || invalidPortions || !hasValidComposition) return;

    createRecipe.mutate({
      name: name.trim(),
      description: description.trim() || undefined,
      categoryId: categoryId && categoryId !== "none" ? categoryId : undefined,
      allergens: detectedAllergens,
      isVegan,
      isGlutenFree,
      isLactoseFree,
      servings: portionCount(servings),
      totalYieldGrams: totalYieldGrams || null,
      instructions: instructions.filter((instruction) => instruction.trim()),
      recipeIngredients: recipeIngredients.filter((ri) => ri.ingredientId && ri.quantity),
      recipeSubrecipes: recipeSubrecipes.filter((sr) => sr.childRecipeId && sr.quantity),
    });
  };

  const formatSubUnit = (unit: string) => {
    if (unit === "portions") return isPl ? "porcje" : "portions";
    return unit;
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={value => {
        if (savingPhoto || createRecipe.isPending) return;
        setOpen(value);
        if (!value) setFromPhoto(false);
      }}
      title={fromPhoto ? (isPl ? "Przepis ze zdjęcia" : "Recipe from photo") : mode === "edit" ? t("recipeForm.edit") : t("recipeForm.add")}
      description={fromPhoto ? undefined : t("recipeForm.dialogDescription")}
      className="sm:max-w-3xl max-h-[90vh] overflow-y-auto"
      testId="dialog-add-recipe"
      trigger={trigger || (
        <Button data-testid="button-add-recipe">
          <Plus size={16} className="mr-2" />
          {t("recipes.add")}
        </Button>
      )}
      footer={!fromPhoto && (
        <div className="flex justify-end space-x-2">
          <Button type="button" variant="outline" disabled={createRecipe.isPending} onClick={() => setOpen(false)} data-testid="button-cancel">
            {draft.hasDraft ? (isPl ? "Zamknij" : "Close") : t("common.cancel")}
          </Button>
          <Button
            type="submit"
            form="recipe-form"
            disabled={draft.loading || createRecipe.isPending || !name.trim() || invalidPortions || !hasValidComposition}
            data-testid="button-save-recipe"
          >
            {createRecipe.isPending
              ? (mode === "edit" ? t("common.saving") : t("recipeForm.adding"))
              : (mode === "edit" ? t("recipeForm.update") : t("recipes.add"))
            }
          </Button>
        </div>
      )}
    >
      {fromPhoto ? (
        <PhotoPanel saving={savingPhoto} setSaving={setSavingPhoto} close={(saved) => {
          setFromPhoto(false);
          if (saved) setOpen(false);
        }} />
      ) : <>
      {draft.message && <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-xs">
        <span role="status">{draft.message}</span>
        {draft.hasDraft && <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={createRecipe.isPending} onClick={async()=>{
          if (window.confirm(isPl ? "Odrzucić niezapisane zmiany w szkicu?" : "Discard unsaved draft changes?") && await draft.discard()) setOpen(false);
        }}>{isPl ? "Odrzuć szkic" : "Discard draft"}</Button>}
      </div>}
      {mode === "add" && (
        <Button type="button" variant="outline" className="mb-5 min-h-12 w-full border-secondary/50 bg-muted text-primary" data-testid="new-recipe-from-photo" disabled={createRecipe.isPending} onClick={() => setFromPhoto(true)}>
          <Camera className="text-secondary" />{isPl ? "Wczytaj przepis ze zdjęcia" : "Import recipe from photo"}
        </Button>
      )}
      <fieldset className="min-w-0" disabled={draft.loading || createRecipe.isPending}>
      <form id="recipe-form" onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Information */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label htmlFor="name">{t("recipeForm.name")}</Label>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("recipeForm.namePlaceholder")}
              style={{ fontSize: "16px" }}
              required
              data-testid="input-recipe-name"
            />
          </div>

          <div>
            <Label htmlFor="category">{t("recipes.category")}</Label>
            <div className="flex space-x-2">
              <Select value={categoryId} onValueChange={setCategoryId} data-testid="select-recipe-category">
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder={t("recipeForm.selectCategory")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("recipeForm.noCategory")}</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.id}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <RecipeCategoryDialog />
            </div>
          </div>
        </div>

        <div>
          <Label htmlFor="description">{t("recipeForm.description")}</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("recipeForm.descriptionPlaceholder")}
            rows={3}
            data-testid="input-recipe-description"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="recipe-servings">{isPl ? "Bazowa liczba porcji (opcjonalnie)" : "Base portions (optional)"}</Label>
          <Input id="recipe-servings" data-testid="recipe-servings" className="text-base" inputMode="numeric" maxLength={7}
            value={servings} onChange={e=>setServings(e.target.value)} aria-invalid={invalidPortions} />
          <p className={`mt-1 text-xs ${invalidPortions ? 'text-destructive':'text-muted-foreground'}`}>
            {invalidPortions ? (isPl ? 'Podaj liczbę całkowitą od 1 do 1 000 000.' : 'Enter a whole number from 1 to 1,000,000.')
              : (isPl ? 'Ile porcji uzyskujesz z całej receptury?' : 'How many portions does this recipe make?')}
          </p>
        </div>
        <div>
          <Label htmlFor="totalYieldGrams">{t("recipeForm.totalYield")}</Label>
          <Input
            id="totalYieldGrams"
            type="number"
            step="1"
            value={totalYieldGrams}
            onChange={(e) => setTotalYieldGrams(e.target.value)}
            placeholder={t("recipeForm.totalYieldPlaceholder")}
            data-testid="input-total-yield-grams"
          />
          <p className="text-xs text-muted-foreground mt-1">
            {t("recipeForm.totalYieldHelp")}
          </p>
        </div>

        </div>
        {/* Instructions Section */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <Label>{t("recipeForm.instructions")}</Label>
            <Button type="button" variant="outline" size="sm" onClick={addInstruction} data-testid="button-add-instruction">
              <Plus size={16} className="mr-2" />
              {t("recipeForm.addStep")}
            </Button>
          </div>

          <div className="space-y-3">
            {instructions.map((instruction, index) => (
              <div key={index} className="flex gap-3 items-start">
                <div className="flex-shrink-0 w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center text-sm font-medium text-primary mt-1">
                  {index + 1}
                </div>
                <div className="flex-1">
                  <Textarea
                    value={instruction}
                    onChange={(e) => updateInstruction(index, e.target.value)}
                    placeholder={t("recipeForm.stepPlaceholder", { step: index + 1 })}
                    rows={2}
                    data-testid={`textarea-instruction-${index}`}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => removeInstruction(index)}
                  data-testid={`button-remove-instruction-${index}`}
                  className="mt-1"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            ))}

            {instructions.length === 0 && (
              <p className="text-muted-foreground text-sm">{t("recipeForm.noSteps")}</p>
            )}
          </div>
        </div>

        {/* Ingredients Section */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <Label>{t("recipes.ingredients")}</Label>
            <Button type="button" variant="outline" size="sm" onClick={addIngredient} data-testid="button-add-ingredient-to-recipe">
              <Plus size={16} className="mr-2" />
              {t("ingredients.add")}
            </Button>
          </div>

          <div className="space-y-3">
            {recipeIngredients.map((item, index) => {
              const recipeDetail = recipeDetails[index];
              return (
                <div key={index} className="flex gap-3 items-end">
                  <div className="flex-1">
                    <Select
                      value={item.ingredientId}
                      onValueChange={(value) => updateIngredient(index, "ingredientId", value)}
                      data-testid={`select-ingredient-${index}`}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t("recipeForm.selectIngredient")} />
                      </SelectTrigger>
                      <SelectContent>
                        {ingredients.map((ingredient) => (
                          <SelectItem key={ingredient.id} value={ingredient.id}>
                            {ingredient.name} ({Number(ingredient.costPerUnit).toFixed(2)} {priceUnit(ingredient, isPl)})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24">
                    <Input
                      type="number"
                      step="any"
                      value={item.quantity}
                      onChange={(e) => updateIngredient(index, "quantity", e.target.value)}
                      placeholder="500"
                      data-testid={`input-quantity-${index}`}
                    />
                  </div>
                  <div className="w-20">
                    <Select
                      value={item.unit}
                      onValueChange={(value) => updateIngredient(index, "unit", value)}
                      data-testid={`select-unit-${index}`}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="g">g</SelectItem>
                        <SelectItem value="kg">kg</SelectItem>
                        <SelectItem value="ml">ml</SelectItem>
                        <SelectItem value="l">l</SelectItem>
                        <SelectItem value="pcs">{t("recipeForm.pieces")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {recipeDetail && recipeDetail.percentage > 0 && (
                    <div className="w-16 tabular-nums text-sm font-medium text-secondary text-right">
                      {recipeDetail.percentage.toFixed(1)}%
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeIngredient(index)}
                    data-testid={`button-remove-ingredient-${index}`}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              );
            })}

            {recipeIngredients.length === 0 && (
              <p className="text-muted-foreground text-sm">{t("recipeForm.noIngredients")}</p>
            )}
          </div>
        </div>

        {/* Subrecipes Section */}
        <div className="border-t pt-4">
          <div className="flex items-center justify-between mb-3">
            <Label className="flex items-center gap-1.5">
              <Layers size={15} className="text-secondary" />
              {isPl ? "Półprodukty (inne przepisy)" : "Sub-recipes (other recipes)"}
            </Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addSubrecipe}
              disabled={availableSubrecipes.length === 0}
              data-testid="button-add-subrecipe-to-recipe"
            >
              <Plus size={16} className="mr-2" />
              {isPl ? "Dodaj półprodukt" : "Add sub-recipe"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mb-3">
            {isPl
              ? "Dodaj zapisany przepis (np. biszkopt, żelkę, krem) w gramach, kilogramach lub porcjach (1 porcja = cała baza półproduktu)."
              : "Include a saved recipe (e.g. sponge, jelly, cream) in grams, kilograms, or portions (1 portion = full sub-recipe batch)."}
          </p>

          <div className="space-y-3">
            {recipeSubrecipes.map((item, index) => {
              const detail = subrecipeDetails[index];
              return (
                <div key={index} className="flex gap-3 items-end">
                  <div className="flex-1">
                    <Select
                      value={item.childRecipeId}
                      onValueChange={(value) => updateSubrecipe(index, "childRecipeId", value)}
                      data-testid={`select-subrecipe-${index}`}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={isPl ? "Wybierz półprodukt…" : "Select sub-recipe…"} />
                      </SelectTrigger>
                      <SelectContent>
                        {availableSubrecipes.map((r) => {
                          const m = calculateRecipeMetrics(r, recipeMap);
                          return (
                            <SelectItem key={r.id} value={r.id}>
                              {r.name} ({m.costPerKg.toFixed(2)} PLN/kg)
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-24">
                    <Input
                      type="number"
                      step="any"
                      value={item.quantity}
                      onChange={(e) => updateSubrecipe(index, "quantity", e.target.value)}
                      placeholder="300"
                      data-testid={`input-subrecipe-quantity-${index}`}
                    />
                  </div>
                  <div className="w-28">
                    <Select
                      value={item.unit}
                      onValueChange={(value) => updateSubrecipe(index, "unit", value)}
                      data-testid={`select-subrecipe-unit-${index}`}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="g">g</SelectItem>
                        <SelectItem value="kg">kg</SelectItem>
                        <SelectItem value="portions">{isPl ? "porcje" : "portions"}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {detail && detail.percentage > 0 && (
                    <div className="w-16 tabular-nums text-sm font-medium text-secondary text-right">
                      {detail.percentage.toFixed(1)}%
                    </div>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeSubrecipe(index)}
                    data-testid={`button-remove-subrecipe-${index}`}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              );
            })}

            {recipeSubrecipes.length === 0 && (
              <p className="text-muted-foreground text-sm">
                {isPl ? "Brak dodanych półproduktów." : "No sub-recipes added."}
              </p>
            )}
          </div>
        </div>

        {/* Cost and Allergen Information */}
        {(recipeIngredients.length > 0 || recipeSubrecipes.length > 0) && (
          <div className="bg-muted p-4 rounded-lg">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-medium flex items-center">
                <Calculator size={16} className="mr-2" />
                {t("recipeForm.analysis")}
              </h4>
              <div className="text-right">
                <div className="text-lg font-bold text-primary">
                  {t("recipeForm.totalCost", { cost: totalCost.toFixed(2) })}
                </div>
                <div className="text-sm text-muted-foreground">
                  {t("recipeForm.totalWeight", { weight: (totalWeight * 1000).toFixed(0) })}
                </div>
              </div>
            </div>

            {validDetails.length > 0 && (
              <div className="mb-3">
                <Label className="text-sm font-medium">{t("recipeForm.ingredientBreakdown")}</Label>
                <div className="mt-2 space-y-1">
                  {validDetails.map((detail, index) => (
                    <div key={`${detail.id}-${index}`} className="flex justify-between items-center text-sm">
                      <span className="font-medium flex items-center gap-1.5">
                        {detail.isSubrecipe && <Layers size={12} className="text-secondary" />}
                        {detail.name}
                      </span>
                      <div className="flex items-center space-x-3">
                        <span className="tabular-nums">{detail.quantity} {formatSubUnit(detail.unit)}</span>
                        <span className="tabular-nums text-secondary font-medium">{detail.percentage.toFixed(1)}%</span>
                        <span className="tabular-nums text-muted-foreground">{detail.cost.toFixed(2)} PLN</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {detectedAllergens.length > 0 && (
              <div className="mb-3">
                <Label className="text-sm font-medium">{t("recipeForm.detectedAllergens")}</Label>
                <div className="flex flex-wrap gap-1 mt-1">
                  {allergenLabels(detectedAllergens, t).map((allergen) => (
                    <Badge key={allergen} variant="allergen" className="text-xs">
                      {allergen}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex space-x-4 text-sm">
              <span className={isVeganCompatible ? "text-success" : "text-muted-foreground"}>
                {isVeganCompatible ? "✓" : "✗"} {t("recipe.vegan")}
              </span>
              <span className={isGlutenFreeCompatible ? "text-success" : "text-muted-foreground"}>
                {isGlutenFreeCompatible ? "✓" : "✗"} {t("recipe.glutenFree")}
              </span>
              <span className={isLactoseFreeCompatible ? "text-success" : "text-muted-foreground"}>
                {isLactoseFreeCompatible ? "✓" : "✗"} {t("recipe.lactoseFree")}
              </span>
            </div>
          </div>
        )}
      </form>
      </fieldset>
      </>}
    </ResponsiveDialog>
  );
}
