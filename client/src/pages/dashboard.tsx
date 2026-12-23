import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import RecipeCard from "@/components/recipe-card";
import AddRecipeDialog from "@/components/add-recipe-dialog";
import RecipeScaleDialog from "@/components/recipe-scale-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BookOpen, Sprout, ChevronRight, Package, Plus, ClipboardList, Calculator } from "lucide-react";
import type { RecipeWithDetails } from "@shared/schema";
import { useI18n } from "@/i18n";

export default function Dashboard() {
  const { t, language } = useI18n();
  const isPl = language === "pl";
  const { data: stats } = useQuery<{
    totalRecipes: number;
    activeIngredients: number;
    lowStockItems: number;
    totalCategories: number;
  }>({
    queryKey: ["/api/stats"],
  });

  const { data: recipes = [] } = useQuery<RecipeWithDetails[]>({
    queryKey: ["/api/recipes"],
  });

  const recipeMap = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const recentRecipes = recipes.slice(0, 6);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />

      <main className="flex-1 overflow-y-auto pb-16 md:pb-0 bg-background">
        <Header title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />

        <div className="p-4 md:p-6 space-y-5">
          {/* Quick Actions Bar */}
          <div className="flex flex-wrap gap-2.5" data-testid="dashboard-quick-actions">
            <AddRecipeDialog
              trigger={
                <Button className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground" data-testid="quick-action-new-recipe">
                  <Plus size={16} />
                  {isPl ? "Nowy przepis" : "New recipe"}
                </Button>
              }
            />
            <Link href="/production-plan">
              <Button variant="outline" className="gap-2 bg-white border-border hover:bg-accent" data-testid="quick-action-new-plan">
                <ClipboardList size={16} className="text-secondary" />
                {isPl ? "+ Nowy plan produkcji" : "+ New production plan"}
              </Button>
            </Link>
            <RecipeScaleDialog
              defaultMode="pan"
              trigger={
                <Button variant="outline" className="gap-2 bg-white border-border hover:bg-accent" data-testid="quick-action-scale-pan">
                  <Calculator size={16} className="text-secondary" />
                  {isPl ? "Przelicz rant / przepis" : "Scale pan / recipe"}
                </Button>
              }
            />
          </div>

          {/* Stats Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
            <Card className="bg-white border-border shadow-sm overflow-hidden" data-testid="stat-total-recipes">
              <div className="h-1 bg-primary" />
              <CardContent className="p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("nav.recipes")}</p>
                    <p className="text-3xl font-bold text-foreground mt-1">{stats?.totalRecipes ?? "—"}</p>
                  </div>
                  <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                    <BookOpen className="text-primary" size={18} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white border-border shadow-sm overflow-hidden" data-testid="stat-active-ingredients">
              <div className="h-1 bg-secondary" />
              <CardContent className="p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("nav.ingredients")}</p>
                    <p className="text-3xl font-bold text-foreground mt-1">{stats?.activeIngredients ?? "—"}</p>
                  </div>
                  <div className="w-10 h-10 bg-secondary/10 rounded-xl flex items-center justify-center">
                    <Sprout className="text-secondary" size={18} />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white border-border shadow-sm overflow-hidden" data-testid="stat-categories">
              <div className="h-1 bg-blue-400" />
              <CardContent className="p-4 md:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{t("dashboard.categories")}</p>
                    <p className="text-3xl font-bold text-foreground mt-1">{stats?.totalCategories ?? "—"}</p>
                  </div>
                  <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                    <Package className="text-blue-500" size={18} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Single Recent Recipes Section */}
          <Card className="bg-white border-border shadow-sm" data-testid="recent-recipes">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <h3 className="font-semibold text-foreground" style={{ fontFamily: 'var(--font-heading)' }}>
                {t("dashboard.recentRecipes")}
              </h3>
              <Link href="/recipes">
                <Button variant="ghost" size="sm" className="text-secondary hover:text-secondary/80 text-xs gap-1 h-7 px-2">
                  {t("dashboard.all")} <ChevronRight size={13} />
                </Button>
              </Link>
            </div>
            <div className="p-4">
              {recentRecipes.length === 0 ? (
                <p className="text-muted-foreground text-sm py-4 text-center">{t("dashboard.noRecipes")}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {recentRecipes.map((recipe) => (
                    <RecipeCard key={recipe.id} recipe={recipe} recipeMap={recipeMap} />
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
