import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Edit, Copy, Calculator, Utensils, Layers } from "lucide-react";
import type { RecipeWithDetails } from "@shared/schema";
import { calculateRecipeMetrics } from "@shared/recipeMetrics";
import RecipeNutrition from "./recipe-nutrition";
import AddRecipeDialog from "./add-recipe-dialog";
import RecipeScaleDialog from "./recipe-scale-dialog";
import { useI18n } from "@/i18n";
import { useToast } from "@/hooks/use-toast";

interface RecipeCardProps {
  recipe: RecipeWithDetails;
  recipeMap?: Map<string, RecipeWithDetails>;
}

export default function RecipeCard({ recipe, recipeMap }: RecipeCardProps) {
  const { t, language } = useI18n();
  const isPl = language === "pl";
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const metrics = calculateRecipeMetrics(recipe, recipeMap);
  const subrecipeCount = recipe.recipeSubrecipes?.length ?? 0;

  const duplicateMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/recipes/${recipe.id}/duplicate`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/recipes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({
        title: isPl ? "Przepis zduplikowany" : "Recipe duplicated",
        description: isPl
          ? `Utworzono kopię „${recipe.name} (kopia)”.`
          : `Created copy "${recipe.name} (kopia)".`,
      });
    },
    onError: () => {
      toast({
        title: t("common.error"),
        description: isPl ? "Nie udało się zduplikować przepisu." : "Failed to duplicate recipe.",
        variant: "destructive",
      });
    },
  });

  return (
    <Card className="recipe-card bg-white border border-border rounded-xl shadow-sm hover:shadow-md transition-all overflow-hidden" data-testid={`recipe-card-${recipe.id}`}>
      {/* Gold top accent strip */}
      <div className="h-0.5 bg-gradient-to-r from-secondary/60 via-secondary to-secondary/60" />
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3 gap-2">
          <div className="flex-1 min-w-0">
            <h4 className="font-semibold text-foreground text-base mb-0.5 flex items-center gap-1.5 truncate" data-testid={`recipe-name-${recipe.id}`}>
              <Utensils size={14} className="text-secondary flex-shrink-0" />
              <span className="truncate">{recipe.name}</span>
            </h4>
            {recipe.description && (
              <p className="text-xs text-muted-foreground line-clamp-2" data-testid={`recipe-description-${recipe.id}`}>
                {recipe.description}
              </p>
            )}
          </div>
          <div className="text-right flex-shrink-0">
            <div className="text-base font-bold text-secondary" data-testid={`recipe-cost-${recipe.id}`}>
              {metrics.costPerKg.toFixed(2)} zł
            </div>
            <div className="text-[10px] text-muted-foreground">/ kg</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {recipe.category && (
            <Badge variant="secondary" className="text-xs" data-testid={`recipe-category-${recipe.id}`}>
              {recipe.category.name}
            </Badge>
          )}
          {subrecipeCount > 0 && (
            <Badge variant="outline" className="text-xs text-amber-800 border-amber-300 bg-amber-50">
              <Layers size={10} className="mr-1" />
              {subrecipeCount} {isPl ? "półpr." : "sub."}
            </Badge>
          )}
          {recipe.isVegan && <Badge variant="outline" className="text-xs text-emerald-700 border-emerald-300 bg-emerald-50">{t("recipe.vegan")}</Badge>}
          {recipe.isGlutenFree && <Badge variant="outline" className="text-xs text-blue-700 border-blue-300 bg-blue-50">{t("recipe.glutenFree")}</Badge>}
          {recipe.isLactoseFree && <Badge variant="outline" className="text-xs text-purple-700 border-purple-300 bg-purple-50">{t("recipe.lactoseFree")}</Badge>}
        </div>

        {metrics.allergens.length > 0 && (
          <div className="mb-3">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide mb-1">{t("recipe.allergens")}</div>
            <div className="flex flex-wrap gap-1">
              {metrics.allergens.map((allergen) => (
                <Badge key={allergen} variant="destructive" className="text-[10px]">
                  {allergen}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <div className="mb-3">
          <RecipeNutrition recipeId={recipe.id} compact />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border/60">
          <div className="text-xs text-muted-foreground">
            {recipe.recipeIngredients.length} {recipe.recipeIngredients.length === 1 ? t("recipe.ingredientOne") : recipe.recipeIngredients.length < 5 ? t("recipe.ingredientFew") : t("recipe.ingredientMany")}
          </div>
          <div className="flex items-center gap-0.5">
            <AddRecipeDialog
              recipe={recipe}
              mode="edit"
              trigger={
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-primary" title={isPl ? "Edytuj" : "Edit"} data-testid={`button-edit-recipe-${recipe.id}`}>
                  <Edit size={13} />
                </Button>
              }
            />
            <Button
              size="sm"
              variant="ghost"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-primary"
              title={isPl ? "Duplikuj" : "Duplicate"}
              disabled={duplicateMutation.isPending}
              onClick={() => duplicateMutation.mutate()}
              data-testid={`button-copy-recipe-${recipe.id}`}
            >
              <Copy size={13} />
            </Button>
            <RecipeScaleDialog
              recipe={recipe}
              trigger={
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-primary" title={isPl ? "Skaluj / Przelicz rant" : "Scale / Pan"} data-testid={`button-calculate-recipe-${recipe.id}`}>
                  <Calculator size={13} />
                </Button>
              }
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
