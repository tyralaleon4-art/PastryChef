import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { 
  ClipboardList, 
  Plus, 
  CheckCircle, 
  ChefHat, 
  Trash2,
  Calculator,
  Archive,
  Clock,
  Utensils,
  Factory,
  Printer,
  Copy,
} from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { expandRecipeToBaseIngredients, getRecipeBaseWeightGrams } from "@shared/recipeMetrics";
import type { 
  ProductionPlanWithDetails, 
  RecipeWithDetails,
  InsertProductionPlan,
  InsertProductionPlanRecipe,
  ProductionPlanRecipe
} from "@shared/schema";

type ProductionPlanRecipeWithDetails = ProductionPlanRecipe & { 
  recipe: RecipeWithDetails;
};
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { useI18n } from "@/i18n";
import { enProduction, plProduction } from "@/i18n/production";

interface ScaledIngredientRequirement {
  ingredientId: string;
  ingredientName: string;
  totalQuantity: number;
  unit: string;
  completed: boolean;
  recipes: Array<{
    recipeName: string;
    quantity: number;
  }>;
}


export default function ProductionPlan() {
  const { language } = useI18n();
  const translations = language === "en" ? enProduction : plProduction;
  const t = (key: string, values: Record<string, string | number> = {}) => {
    const entry = translations[key] ?? key;
    return typeof entry === "function" ? entry(values) : entry;
  };
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<ProductionPlanWithDetails | null>(null);
  const [newPlanName, setNewPlanName] = useState("");
  const [newPlanDescription, setNewPlanDescription] = useState("");
  const [isNewPlanDialogOpen, setIsNewPlanDialogOpen] = useState(false);
  const [isAddRecipeDialogOpen, setIsAddRecipeDialogOpen] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState("");
  const [targetWeight, setTargetWeight] = useState("");
  const [targetUnit, setTargetUnit] = useState("g");
  const [isRecipeProductionDialogOpen, setIsRecipeProductionDialogOpen] = useState(false);
  const [selectedRecipeForProduction, setSelectedRecipeForProduction] = useState<ProductionPlanRecipeWithDetails | null>(null);
  const [completedIngredients, setCompletedIngredients] = useState<Set<string>>(new Set());
  const [completedInstructions, setCompletedInstructions] = useState<Set<number>>(new Set());
  const [checkedShoppingKeys, setCheckedShoppingKeys] = useState<Set<string>>(new Set());

  const { toast } = useToast();

  // Functions for recipe production mode
  const toggleIngredientCompletion = (ingredientId: string) => {
    setCompletedIngredients(prev => {
      const newSet = new Set(prev);
      if (newSet.has(ingredientId)) {
        newSet.delete(ingredientId);
      } else {
        newSet.add(ingredientId);
      }
      return newSet;
    });
  };

  const toggleInstructionCompletion = (index: number) => {
    setCompletedInstructions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(index)) {
        newSet.delete(index);
      } else {
        newSet.add(index);
      }
      return newSet;
    });
  };

  // Calculate production progress for selected recipe
  const calculateRecipeProgress = () => {
    if (!selectedRecipeForProduction) return 0;
    
    const totalIngredients = selectedRecipeForProduction.recipe.recipeIngredients.length;
    const totalInstructions = selectedRecipeForProduction.recipe.instructions?.length || 0;
    const totalSteps = totalIngredients + totalInstructions;
    
    if (totalSteps === 0) return 100;
    
    const completedSteps = completedIngredients.size + completedInstructions.size;
    return Math.round((completedSteps / totalSteps) * 100);
  };

  // Reset production state when opening modal
  const openRecipeProductionModal = (planRecipe: ProductionPlanRecipeWithDetails) => {
    setSelectedRecipeForProduction(planRecipe);
    setCompletedIngredients(new Set());
    setCompletedInstructions(new Set());
    setIsRecipeProductionDialogOpen(true);
  };

  // Fetch production plans
  const { data: productionPlans = [] } = useQuery<ProductionPlanWithDetails[]>({
    queryKey: ["/api/production-plans"],
  });

  // Fetch recipes for adding to plan
  const { data: recipes = [] } = useQuery<RecipeWithDetails[]>({
    queryKey: ["/api/recipes"],
  });

  // Create new production plan
  const createPlanMutation = useMutation({
    mutationFn: async (planData: InsertProductionPlan) => {
      return apiRequest("POST", "/api/production-plans", planData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/production-plans"] });
      setNewPlanName("");
      setNewPlanDescription("");
      setIsNewPlanDialogOpen(false);
      toast({ title: t("planCreated") });
    },
    onError: () => {
      toast({ title: t("planCreateFailed"), variant: "destructive" });
    }
  });

  // Add recipe to plan
  const addRecipeMutation = useMutation({
    mutationFn: async ({ planId, recipeData }: { planId: string, recipeData: InsertProductionPlanRecipe }) => {
      return apiRequest("POST", `/api/production-plans/${planId}/recipes`, recipeData);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/production-plans"] });
      setSelectedRecipeId("");
      setTargetWeight("");
      setTargetUnit("g");
      setIsAddRecipeDialogOpen(false);
      toast({ title: t("recipeAdded") });
    },
    onError: () => {
      toast({ title: t("recipeAddFailed"), variant: "destructive" });
    }
  });

  // Update recipe progress
  const updateRecipeMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string, data: Partial<InsertProductionPlanRecipe> }) => {
      return apiRequest("PUT", `/api/production-plan-recipes/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/production-plans"] });
    }
  });

  // Archive production plan
  const archivePlanMutation = useMutation({
    mutationFn: async (planId: string) => {
      return apiRequest("PUT", `/api/production-plans/${planId}/archive`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/production-plans"] });
      setSelectedPlanId("");
      setSelectedPlan(null);
      toast({ title: t("planArchived") });
    },
    onError: () => {
      toast({ title: t("planArchiveFailed"), variant: "destructive" });
    }
  });

  // Remove recipe from production plan
  const removeRecipeMutation = useMutation({
    mutationFn: async (recipeId: string) => {
      return apiRequest("DELETE", `/api/production-plan-recipes/${recipeId}`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/production-plans"] });
      toast({ title: t("recipeRemoved"), description: t("recipeRemovedDescription") });
    },
    onError: () => {
      toast({ title: t("error"), description: t("recipeRemoveFailed"), variant: "destructive" });
    }
  });

  // Helper function to convert units for scaling
  const convertToGrams = (quantity: number, unit: string): number => {
    switch (unit) {
      case 'g': return quantity;
      case 'kg': return quantity * 1000;
      case 'ml': return quantity; // Assuming 1ml ≈ 1g for most ingredients
      case 'l': return quantity * 1000;
      case 'pcs': return quantity * 100; // Rough estimate: 1 piece ≈ 100g
      default: return quantity;
    }
  };


  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  // Calculate aggregate ingredient requirements for planning mode (expanding sub-recipes to base ingredients)
  const aggregateIngredients = useMemo((): ScaledIngredientRequirement[] => {
    if (!selectedPlan) return [];

    const ingredientMap = new Map<string, ScaledIngredientRequirement>();

    selectedPlan.productionPlanRecipes.forEach((planRecipe) => {
      const recipe = recipeMap.get(planRecipe.recipeId) ?? planRecipe.recipe;
      const targetGrams =
        planRecipe.targetUnit === "kg"
          ? Number(planRecipe.targetWeight) * 1000
          : Number(planRecipe.targetWeight);

      const originalWeight = getRecipeBaseWeightGrams(recipe, recipeMap);
      if (originalWeight <= 0) return;

      const scaleFactor = targetGrams / originalWeight;
      const expandedLines = expandRecipeToBaseIngredients(recipe, scaleFactor, recipeMap);

      expandedLines.forEach((line) => {
        const key = `${line.ingredientId}::${line.unit}`;
        if (ingredientMap.has(key)) {
          const existing = ingredientMap.get(key)!;
          existing.totalQuantity += line.quantity;
          existing.recipes.push({
            recipeName: line.sourceRecipeName,
            quantity: line.quantity,
          });
        } else {
          ingredientMap.set(key, {
            ingredientId: key,
            ingredientName: line.ingredientName,
            totalQuantity: line.quantity,
            unit: line.unit,
            completed: false,
            recipes: [
              {
                recipeName: line.sourceRecipeName,
                quantity: line.quantity,
              },
            ],
          });
        }
      });
    });

    return Array.from(ingredientMap.values()).sort((a, b) =>
      a.ingredientName.localeCompare(b.ingredientName, language === "pl" ? "pl" : "en"),
    );
  }, [selectedPlan, recipeMap, language]);

  const formatShoppingAmount = (qty: number, unit: string): string => {
    const u = unit.toLowerCase();
    if (u === "g" && qty >= 1000) {
      return `${(qty / 1000).toFixed(2).replace(/\.?0+$/, "")} kg`;
    }
    if (u === "ml" && qty >= 1000) {
      return `${(qty / 1000).toFixed(2).replace(/\.?0+$/, "")} l`;
    }
    const formatted = qty >= 10 ? Math.round(qty).toString() : qty.toFixed(1).replace(/\.0$/, "");
    const displayUnit = u === "pcs" ? (language === "pl" ? "szt." : "pcs") : unit;
    return `${formatted} ${displayUnit}`;
  };

  const handleCopyShoppingList = () => {
    if (!selectedPlan || aggregateIngredients.length === 0) return;
    const isPl = language === "pl";
    const header = isPl
      ? `Lista zakupów — ${selectedPlan.name}`
      : `Shopping list — ${selectedPlan.name}`;
    const lines = aggregateIngredients.map(
      (item) => `• ${item.ingredientName}: ${formatShoppingAmount(item.totalQuantity, item.unit)}`,
    );
    const text = [header, "", ...lines].join("\n");

    navigator.clipboard
      .writeText(text)
      .then(() => {
        toast({
          title: isPl ? "Skopiowano listę zakupów" : "Shopping list copied",
          description: isPl
            ? "Lista jest gotowa do wklejenia w WhatsApp lub SMS."
            : "List is ready to paste into WhatsApp or SMS.",
        });
      })
      .catch(() => {
        toast({
          title: isPl ? "Nie udało się skopiować" : "Copy failed",
          variant: "destructive",
        });
      });
  };

  // Update selected plan when planId changes
  useEffect(() => {
    if (selectedPlanId) {
      const plan = productionPlans.find(p => p.id === selectedPlanId);
      setSelectedPlan(plan || null);
    } else {
      setSelectedPlan(null);
    }
  }, [selectedPlanId, productionPlans]);

  const handleCreatePlan = () => {
    if (!newPlanName.trim()) {
      toast({ title: t("planNameRequired"), variant: "destructive" });
      return;
    }

    createPlanMutation.mutate({
      name: newPlanName,
      description: newPlanDescription,
      status: "active"
    });
  };

  const handleAddRecipe = () => {
    if (!selectedRecipeId || !targetWeight || !selectedPlanId) {
      toast({ title: t("fillAllFields"), variant: "destructive" });
      return;
    }

    addRecipeMutation.mutate({
      planId: selectedPlanId,
      recipeData: {
        planId: selectedPlanId,
        recipeId: selectedRecipeId,
        targetWeight: targetWeight,
        targetUnit,
        completed: false,
        completedIngredients: [],
        completedInstructions: []
      }
    });
  };

  const handleToggleRecipeComplete = (planRecipeId: string, completed: boolean) => {
    updateRecipeMutation.mutate({
      id: planRecipeId,
      data: { completed }
    });
  };

  const handleExportPlan = (planId: string) => {
    window.location.href = `/api/production-plans/${planId}/print`;
  };


  return (
    <div className="min-h-screen bg-background">
      <div className="flex min-h-screen md:h-screen flex-col md:flex-row md:overflow-hidden">
        <div className="hidden md:block">
          <Sidebar />
        </div>
        
        <div className="flex-1 flex flex-col min-h-0">
          <Header 
            title={t("title")}
            subtitle={t("subtitle")}
          />
          
          <main className="flex-1 overflow-y-auto px-4 md:px-6 pb-16 md:pb-0">
            <div className="max-w-7xl mx-auto py-4 md:py-6">
              {/* Plan Selection and Creation */}
              <Card className="mb-6">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span className="flex items-center">
                      <ClipboardList className="mr-2" size={20} />
                       {t("managePlans")}
                    </span>
                    <ResponsiveDialog 
                      open={isNewPlanDialogOpen} 
                      onOpenChange={setIsNewPlanDialogOpen}
                       title={t("newPlanTitle")}
                      trigger={
                        <Button data-testid="button-create-plan">
                          <Plus className="mr-2" size={16} />
                           {t("newPlan")}
                        </Button>
                      }
                      footer={
                        <div className="flex justify-end space-x-2">
                          <Button variant="outline" onClick={() => setIsNewPlanDialogOpen(false)}>
                             {t("cancel")}
                          </Button>
                          <Button onClick={handleCreatePlan} disabled={createPlanMutation.isPending} data-testid="button-save-plan">
                             {createPlanMutation.isPending ? t("creating") : t("create")}
                          </Button>
                        </div>
                      }
                      className="max-w-lg"
                    >
                      <div className="space-y-4">
                        <div>
                          <Label htmlFor="plan-name">{t("planName")}</Label>
                          <Input
                            id="plan-name"
                            value={newPlanName}
                            onChange={(e) => setNewPlanName(e.target.value)}
                            placeholder={t("planNamePlaceholder")}
                            data-testid="input-plan-name"
                          />
                        </div>
                        <div>
                          <Label htmlFor="plan-description">{t("planDescription")}</Label>
                          <Textarea
                            id="plan-description"
                            value={newPlanDescription}
                            onChange={(e) => setNewPlanDescription(e.target.value)}
                            placeholder={t("planDescriptionPlaceholder")}
                            data-testid="input-plan-description"
                          />
                        </div>
                      </div>
                    </ResponsiveDialog>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="plan-select">{t("selectPlan")}</Label>
                      <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
                        <SelectTrigger data-testid="select-plan">
                          <SelectValue placeholder={t("selectPlanPlaceholder")} />
                        </SelectTrigger>
                        <SelectContent>
                          {productionPlans.map(plan => (
                            <SelectItem key={plan.id} value={plan.id}>
                              <div>
                                <div className="font-medium">{plan.name}</div>
                                {plan.description && (
                                  <div className="text-sm text-muted-foreground">{plan.description}</div>
                                )}
                              </div>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Selected Plan Details */}
              {selectedPlan && (
                <div className="space-y-6">
                  {/* Plan Header */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        <div>
                          <h2 className="text-xl font-bold" data-testid="text-plan-name">{selectedPlan.name}</h2>
                          {selectedPlan.description && (
                            <p className="text-muted-foreground mt-1">{selectedPlan.description}</p>
                          )}
                        </div>
                        <Badge variant={selectedPlan.status === "active" ? "default" : "secondary"}>
                           {selectedPlan.status === "active" ? t("active") : selectedPlan.status === "completed" ? t("completed") : t("archived")}
                        </Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="text-sm text-muted-foreground">
                             {t("recipeCount", { count: selectedPlan.productionPlanRecipes.length })}
                          </p>
                          <p className="text-sm text-muted-foreground">
                             {t("completedCount", { count: selectedPlan.productionPlanRecipes.filter(r => r.completed).length })}
                          </p>
                        </div>
                        <div className="flex space-x-2 flex-wrap gap-2">
                          <Button 
                            variant="outline" 
                            onClick={() => handleExportPlan(selectedPlan.id)}
                            data-testid="button-export-plan"
                          >
                            <Printer className="mr-2" size={16} />
                             {t("print")}
                          </Button>
                          <Button 
                            variant="outline" 
                            onClick={() => archivePlanMutation.mutate(selectedPlan.id)}
                            disabled={archivePlanMutation.isPending}
                            data-testid="button-archive-plan"
                          >
                            <Archive className="mr-2" size={16} />
                             {archivePlanMutation.isPending ? t("archiving") : t("archive")}
                          </Button>
                          <ResponsiveDialog 
                            open={isAddRecipeDialogOpen} 
                            onOpenChange={setIsAddRecipeDialogOpen}
                             title={t("addRecipeTitle")}
                            trigger={
                              <Button data-testid="button-add-recipe">
                                <Plus className="mr-2" size={16} />
                                 {t("addRecipe")}
                              </Button>
                            }
                            footer={
                              <div className="flex justify-end space-x-2">
                                <Button variant="outline" onClick={() => setIsAddRecipeDialogOpen(false)}>
                                   {t("cancel")}
                                </Button>
                                <Button onClick={handleAddRecipe} disabled={addRecipeMutation.isPending} data-testid="button-save-recipe">
                                   {addRecipeMutation.isPending ? t("adding") : t("add")}
                                </Button>
                              </div>
                            }
                            className="max-w-lg"
                          >
                            <div className="space-y-4">
                              <div>
                                 <Label htmlFor="recipe-select">{t("recipe")}</Label>
                                <Select value={selectedRecipeId} onValueChange={setSelectedRecipeId}>
                                  <SelectTrigger data-testid="select-recipe">
                                     <SelectValue placeholder={t("selectRecipePlaceholder")} />
                                  </SelectTrigger>
                                  <SelectContent className="z-50">
                                    {recipes.map(recipe => (
                                      <SelectItem key={recipe.id} value={recipe.id}>
                                        {recipe.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="sm:col-span-2">
                                   <Label htmlFor="target-weight">{t("targetWeight")}</Label>
                                  <Input
                                    id="target-weight"
                                    type="number"
                                    value={targetWeight}
                                    onChange={(e) => setTargetWeight(e.target.value)}
                                    placeholder="0"
                                    data-testid="input-target-weight"
                                  />
                                </div>
                                <div>
                                   <Label htmlFor="target-unit">{t("unit")}</Label>
                                  <Select value={targetUnit} onValueChange={setTargetUnit}>
                                    <SelectTrigger data-testid="select-unit">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="z-50">
                                      <SelectItem value="g">g</SelectItem>
                                      <SelectItem value="kg">kg</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                            </div>
                          </ResponsiveDialog>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Recipes in Plan */}
                  {selectedPlan.productionPlanRecipes.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center">
                          <ChefHat className="mr-2" size={20} />
                           {t("recipesInPlan")}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {selectedPlan.productionPlanRecipes.map((planRecipe) => (
                            <div key={planRecipe.id} className="border rounded-lg p-4">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-3">
                                  <Checkbox
                                    checked={Boolean(planRecipe.completed)}
                                    onCheckedChange={(checked) => 
                                      handleToggleRecipeComplete(planRecipe.id, Boolean(checked))
                                    }
                                    data-testid={`checkbox-recipe-${planRecipe.id}`}
                                  />
                                  <div>
                                    <h4 className="font-medium" data-testid={`text-recipe-name-${planRecipe.id}`}>
                                      {planRecipe.recipe.name}
                                    </h4>
                                    <p className="text-sm text-muted-foreground">
                                       {t("targetWeight")}: <span className="tabular-nums">{planRecipe.targetWeight} {planRecipe.targetUnit}</span>
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center space-x-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openRecipeProductionModal(planRecipe)}
                                    data-testid={`button-start-recipe-production-${planRecipe.id}`}
                                  >
                                    <Factory className="mr-1" size={14} />
                                     {t("start")}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => removeRecipeMutation.mutate(planRecipe.id)}
                                    disabled={removeRecipeMutation.isPending}
                                    data-testid={`button-remove-recipe-${planRecipe.id}`}
                                  >
                                    <Trash2 className="mr-1" size={14} />
                                     {removeRecipeMutation.isPending ? t("removing") : t("remove")}
                                  </Button>
                                  <Badge variant={planRecipe.completed ? "default" : "secondary"}>
                                     {planRecipe.completed ? t("completed") : t("inProgress")}
                                  </Badge>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Aggregate Ingredient Requirements */}
                  {aggregateIngredients.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center">
                            <Calculator className="mr-2" size={20} />
                             {t("totalIngredientRequirements")}
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleCopyShoppingList}
                            data-testid="button-copy-shopping-list"
                          >
                            <Copy className="mr-2" size={14} />
                            {language === "pl" ? "Kopiuj listę zakupów" : "Copy shopping list"}
                          </Button>
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-3">
                          {aggregateIngredients.map((ingredient) => (
                            <div key={ingredient.ingredientId} className="border rounded-lg p-4">
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center space-x-3">
                                  <Checkbox
                                    checked={checkedShoppingKeys.has(ingredient.ingredientId)}
                                    onCheckedChange={(checked) => {
                                      setCheckedShoppingKeys((prev) => {
                                        const next = new Set(prev);
                                        if (checked) next.add(ingredient.ingredientId);
                                        else next.delete(ingredient.ingredientId);
                                        return next;
                                      });
                                    }}
                                    data-testid={`checkbox-ingredient-${ingredient.ingredientId}`}
                                  />
                                  <div>
                                    <h4 className="font-medium" data-testid={`text-ingredient-name-${ingredient.ingredientId}`}>
                                      {ingredient.ingredientName}
                                    </h4>
                                    <p className="text-sm text-muted-foreground">
                                       {t("total")} <strong className="tabular-nums font-medium text-foreground">{formatShoppingAmount(ingredient.totalQuantity, ingredient.unit)}</strong>
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <div className="ml-6">
                                 <p className="text-xs text-muted-foreground mb-1">{t("recipeDetails")}</p>
                                {ingredient.recipes.map((recipeDetail, index) => (
                                  <p key={index} className="text-xs text-muted-foreground">
                                    • {recipeDetail.recipeName}: <span className="tabular-nums">{recipeDetail.quantity.toFixed(2)} {ingredient.unit}</span>
                                  </p>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}

              {/* Empty State */}
              {!selectedPlan && (
                <Card>
                  <CardContent className="text-center py-8">
                    <ClipboardList className="mx-auto mb-4 text-muted-foreground" size={48} />
                     <h3 className="text-lg font-medium mb-2">{t("noPlan")}</h3>
                    <p className="text-muted-foreground mb-4">
                       {t("noPlanDescription")}
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </main>
        </div>
      </div>
      
      {/* Individual Recipe Production Dialog */}
      <ResponsiveDialog 
        open={isRecipeProductionDialogOpen} 
        onOpenChange={setIsRecipeProductionDialogOpen}
        title={selectedRecipeForProduction ? 
          t("productionTitle", { name: selectedRecipeForProduction.recipe.name }) :
          t("production")
        }
        description={selectedRecipeForProduction ? 
          t("productionTarget", { weight: selectedRecipeForProduction.targetWeight, unit: selectedRecipeForProduction.targetUnit }) :
          undefined
        }
        trigger={<></>}
        footer={
          selectedRecipeForProduction && (
            <div className="flex flex-col sm:flex-row justify-end space-y-2 sm:space-y-0 sm:space-x-2">
              <Button
                variant="outline"
                onClick={() => setIsRecipeProductionDialogOpen(false)}
                data-testid="button-cancel-production"
                className="w-full sm:w-auto"
              >
                {t("close")}
              </Button>
              <Button
                onClick={() => {
                  handleToggleRecipeComplete(selectedRecipeForProduction.id, true);
                  setIsRecipeProductionDialogOpen(false);
                  toast({ title: t("productionCompleted"), description: t("productionCompletedDescription") });
                }}
                data-testid="button-complete-production"
                className="w-full sm:w-auto"
              >
                <CheckCircle className="mr-2" size={16} />
                {t("completeProduction")}
              </Button>
            </div>
          )
        }
        className="max-w-4xl"
      >
          
          {selectedRecipeForProduction && (
            <div className="space-y-6 py-4">
              {/* Production Progress */}
              <div className="border-b pb-4">
                <div className="flex justify-between items-center mb-2">
                  <span className="font-medium">{t("productionProgress")}</span>
                  <span className="text-sm text-muted-foreground">
                    {calculateRecipeProgress()}%
                  </span>
                </div>
                <Progress value={calculateRecipeProgress()} className="h-2" />
              </div>

              {/* Scaled Ingredients Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Utensils className="mr-2" size={18} />
                    {t("ingredients")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {selectedRecipeForProduction.recipe.recipeIngredients.map((recipeIngredient: any) => {
                    const targetGrams = selectedRecipeForProduction.targetUnit === "kg" ? 
                      Number(selectedRecipeForProduction.targetWeight) * 1000 : 
                      Number(selectedRecipeForProduction.targetWeight);
                    
                    // Calculate original recipe weight
                    const originalWeight = selectedRecipeForProduction.recipe.recipeIngredients.reduce((sum: number, ri: any) => {
                      return sum + convertToGrams(Number(ri.quantity), ri.unit);
                    }, 0);
                    
                    const scaleFactor = originalWeight > 0 ? targetGrams / originalWeight : 1;
                    const scaledQuantity = Number(recipeIngredient.quantity) * scaleFactor;
                    
                    return (
                      <div key={recipeIngredient.id} className="flex items-center space-x-3 p-3 rounded-lg border">
                        <Checkbox
                          checked={completedIngredients.has(recipeIngredient.id)}
                          onCheckedChange={() => toggleIngredientCompletion(recipeIngredient.id)}
                          data-testid={`checkbox-recipe-ingredient-${recipeIngredient.id}`}
                        />
                        <div className="flex-1">
                          <div className="font-medium">
                            {recipeIngredient.ingredient.name}
                          </div>
                          <div className="tabular-nums text-sm text-muted-foreground">
                            {scaledQuantity.toFixed(2)} {recipeIngredient.unit}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              {/* Instructions Section */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Clock className="mr-2" size={18} />
                    {t("instructions")}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(selectedRecipeForProduction.recipe.instructions || []).map((instruction: string, index: number) => (
                    <div key={index} className="flex items-start space-x-3 p-3 rounded-lg border">
                      <Checkbox
                        checked={completedInstructions.has(index)}
                        onCheckedChange={() => toggleInstructionCompletion(index)}
                        data-testid={`checkbox-recipe-instruction-${index}`}
                      />
                      <div className="flex-1">
                        <div className="flex items-start space-x-2">
                          <span className="font-bold text-primary min-w-[2rem]">
                            {index + 1}.
                          </span>
                          <span className="leading-relaxed">{instruction}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              {/* Action Buttons */}
              <div className="flex justify-end space-x-2 pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => setIsRecipeProductionDialogOpen(false)}
                  data-testid="button-cancel-production"
                >
                  {t("close")}
                </Button>
                <Button
                  onClick={() => {
                    // TODO: Mark recipe as completed and close dialog
                    handleToggleRecipeComplete(selectedRecipeForProduction.id, true);
                    setIsRecipeProductionDialogOpen(false);
                    toast({ title: t("productionCompleted"), description: t("productionCompletedDescription") });
                  }}
                  data-testid="button-complete-production"
                >
                  <CheckCircle className="mr-2" size={16} />
                  {t("completeProduction")}
                </Button>
              </div>
            </div>
          )}
      </ResponsiveDialog>

    </div>
  );
}