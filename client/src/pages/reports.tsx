import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, RotateCcw } from "lucide-react";
import { BarChart, Bar, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { analyzeRecipes } from "@/lib/recipe-analysis";
import { useToast } from "@/hooks/use-toast";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import AddIngredientDialog from "@/components/add-ingredient-dialog";
import type { IngredientWithStock, ProductionPlanWithDetails, RecipeWithDetails } from "@shared/schema";
import { useI18n } from "@/i18n";

const numeric = "tabular-nums text-right whitespace-nowrap";
const allPlansKey = ["/api/production-plans", "all"] as const;

function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <Card className="min-w-0 p-4">
    <h3 className="text-sm text-muted-foreground">{label}</h3>
    <div className="mt-2 tabular-nums text-lg font-medium break-words">{value}</div>
    {note && <p className="mt-1 text-sm text-secondary break-words">{note}</p>}
  </Card>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <Card className="overflow-hidden">
    <CardHeader className="p-5"><CardTitle className="text-base leading-snug">{title}</CardTitle></CardHeader>
    {children}
  </Card>;
}

export default function Reports() {
  const { language, t } = useI18n();
  const { toast } = useToast();
  const tr = (pl: string, en: string) => language === "en" ? en : pl;
  const number = new Intl.NumberFormat(tr("pl-PL", "en-US"), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format;
  const money = (value: number) => `${number(value)} PLN`;
  const recipes = useQuery<RecipeWithDetails[]>({ queryKey: ["/api/recipes"], staleTime: 0 });
  const ingredients = useQuery<IngredientWithStock[]>({ queryKey: ["/api/ingredients"], staleTime: 0 });
  const plans = useQuery<ProductionPlanWithDetails[]>({
    queryKey: allPlansKey, staleTime: 0,
    queryFn: async () => (await apiRequest("GET", "/api/production-plans?includeArchived=true")).json(),
  });
  const report = useMemo(() => analyzeRecipes(recipes.data ?? [], ingredients.data ?? [], plans.data ?? []),
    [recipes.data, ingredients.data, plans.data]);
  const restore = useMutation({
    mutationFn: (id: string) => apiRequest("PUT", `/api/production-plans/${id}/unarchive`, {}),
    onSuccess: async (_, id) => {
      queryClient.setQueryData<ProductionPlanWithDetails[]>(allPlansKey, old => old?.map(p => p.id === id ? { ...p, archived: false } : p));
      toast({ title: tr("Plan przywrócony", "Plan restored") });
      await Promise.all(["/api/production-plans", "/api/production-plans-archived"].map(url => queryClient.invalidateQueries({ queryKey: [url] })));
    },
    onError: () => toast({ variant: "destructive", title: tr("Nie udało się przywrócić planu", "Could not restore plan") }),
  });
  type Sort = "totalCost" | "costPerKg";
  const [sort, setSort] = useState<{ key: Sort; desc: boolean }>({ key: "costPerKg", desc: true });
  function sortHead(key: Sort, label: string) {
    const selected = sort.key === key;
    const Icon = !selected ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
    return <TableHead className="text-right" aria-sort={!selected ? "none" : sort.desc ? "descending" : "ascending"}>
      <button className="inline-flex items-center gap-1 text-right hover:text-primary" onClick={() => setSort({ key, desc: !selected || !sort.desc })}>
        {label}<Icon className="shrink-0" size={15} />
      </button>
    </TableHead>;
  }
  const sorted = [...report.ranking].sort((a, b) => (a[sort.key] - b[sort.key]) * (sort.desc ? -1 : 1));
  const top = report.ranking.slice(0, 8);
  const empty = <p className="px-5 pb-5 text-sm text-muted-foreground">{tr("Brak danych", "No data")}</p>;
  const supplier = t("ingredients.supplier");
  const recipe = tr("Receptura", "Recipe");
  const price = tr("Cena/kg (PLN)", "Price/kg (PLN)");
  const cost = tr("Koszt surowców (PLN)", "Ingredient cost (PLN)");
  const restoreLabel = tr("Przywróć", "Restore");
  function planTable(title: string, rows: typeof report.active, archive = false) {
    return <Panel title={title}>{!rows.length ? empty : <Table>
      <TableHeader><TableRow><TableHead>Plan</TableHead><TableHead className="text-right">{tr("Receptury", "Recipes")}</TableHead>
        <TableHead className="text-right">{cost}</TableHead>{archive && <TableHead>{t("recipes.actions")}</TableHead>}
      </TableRow></TableHeader>
      <TableBody>{rows.map(plan => <TableRow key={plan.id}>
        <TableCell className="font-medium">{plan.name}</TableCell><TableCell className={numeric}>{plan.productionPlanRecipes.length}</TableCell>
        <TableCell className={numeric}>{number(plan.cost)}</TableCell>
        {archive && <TableCell><Button size="sm" variant="outline" disabled={restore.isPending} onClick={() => restore.mutate(plan.id)}>
          <RotateCcw size={14} />{restoreLabel}</Button></TableCell>}
      </TableRow>)}</TableBody>
    </Table>}</Panel>;
  }
  const queries = [recipes, ingredients, plans];
  return <div className="flex h-screen overflow-hidden">
    <Sidebar />
    <main className="min-w-0 flex-1 overflow-y-auto pb-20 md:pb-0">
      <Header title={tr("Raporty", "Reports")} subtitle={tr("Koszty receptur, surowce i produkcja", "Recipe costs, ingredients and production")} />
      <div className="mx-auto max-w-7xl p-4 md:p-6">
        {queries.some(q => q.isError) ? <Card className="p-5" role="alert">
          {tr("Nie udało się pobrać danych raportu.", "Could not load report data.")}
          <Button variant="outline" className="m-2" onClick={() => queries.forEach(q => void q.refetch())}>{tr("Ponów", "Retry")}</Button>
        </Card> : queries.some(q => q.isPending) ? <p role="status">{tr("Wczytywanie raportu…", "Loading report…")}</p> :
        <Tabs defaultValue="costs">
          <TabsList className="flex w-fit max-w-full h-auto flex-wrap justify-start bg-border/60 [&>button]:px-2 sm:[&>button]:px-4 [&>button]:text-xs sm:[&>button]:text-sm">
            <TabsTrigger value="costs">{tr("Koszty", "Costs")}</TabsTrigger>
            <TabsTrigger value="ingredients">{tr("Składniki", "Ingredients")}</TabsTrigger>
            <TabsTrigger value="plans">{tr("Plany i archiwum", "Plans & archive")}</TabsTrigger>
          </TabsList>
          <TabsContent value="costs" className="mt-5 space-y-5">
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
              <Metric label={tr("Liczba receptur", "Recipes")} value={sorted.length} />
              <Metric label={tr("Średni koszt 1 kg", "Average cost per kg")} value={sorted.length ? money(report.average) : "—"} />
              <Metric label={tr("Najdroższa receptura", "Most expensive recipe")} value={top.length ? money(top[0].costPerKg) + "/kg" : "—"} note={top[0]?.name} />
              <Metric label={tr("Surowce w aktywnych planach", "Ingredients in active plans")} value={money(report.activeCost)} />
            </div>
            {report.missing.some(i => i.missingPrice) && <p className="text-sm text-warning">{tr("Brakujące ceny zaniżają koszty. Uzupełnij je w zakładce Składniki.", "Missing prices understate costs. Update them in Ingredients.")}</p>}
            <Panel title={tr("Najdroższe receptury · Top 8 (PLN/kg)", "Top 8 most expensive recipes (PLN/kg)")}>
              {!top.length ? empty : <div className="pr-3 pb-4 text-xs">
                <ResponsiveContainer width="100%" height={top.length * 40 + 12}>
                  <BarChart data={top} layout="vertical" margin={{ right: 70, left: 0 }}>
                    <XAxis type="number" hide domain={[0, "auto"]} />
                    <YAxis type="category" width={115} dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "#2B1B17" }} tickFormatter={v => v.length > 16 ? v.slice(0, 15) + "…" : v} />
                    <Tooltip cursor={{ fill: "#F7F3EE" }} formatter={v => [money(Number(v)), tr("Koszt/kg", "Cost/kg")]} />
                    <Bar dataKey="costPerKg" barSize={18} radius={[0, 5, 5, 0]} isAnimationActive={false}>
                      {top.map((r, i) => <Cell key={r.id} fill={i === 0 ? "#A47551" : "#2B1B17"} />)}
                      <LabelList dataKey="costPerKg" position="right" formatter={number} className="tabular-nums" fill="#2B1B17" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>}
            </Panel>
            <Panel title={tr("Ranking kosztów receptur", "Recipe cost ranking")}>
              {!sorted.length ? empty : <Table>
                <TableHeader><TableRow>
                  <TableHead>{recipe}</TableHead><TableHead>{t("ingredients.category")}</TableHead>
                  <TableHead className="text-right">{tr("Waga (kg)", "Weight (kg)")}</TableHead>
                  {sortHead("totalCost", cost)}{sortHead("costPerKg", tr("Koszt/kg (PLN)", "Cost/kg (PLN)"))}
                  <TableHead className="text-right">{tr("Sugerowana cena/kg (PLN)", "Suggested price/kg (PLN)")}<br/>Food Cost <span className="tabular-nums">25%</span></TableHead>
                </TableRow></TableHeader>
                <TableBody>{sorted.map(r => <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell><TableCell>{r.category || "—"}</TableCell>
                  <TableCell className={numeric}>{r.totalWeightKg.toFixed(3)}</TableCell>
                  <TableCell className={numeric}>{number(r.totalCost)}</TableCell><TableCell className={numeric}>{number(r.costPerKg)}</TableCell>
                  <TableCell className={`${numeric} text-secondary font-medium`}>{number(r.price)}</TableCell>
                </TableRow>)}</TableBody>
              </Table>}
            </Panel>
          </TabsContent>
          <TabsContent value="ingredients" className="mt-5 space-y-5">
            <Panel title={tr("Brakujące ceny / do uzupełnienia", "Missing prices or suppliers")}>
              {!report.missing.length ? <p className="px-5 pb-5 text-sm text-muted-foreground">{tr("Nie ma brakujących danych.", "No missing data.")}</p> : report.missing.map(({ ingredient, missingPrice, missingSupplier }) =>
                <div key={ingredient.id} className="flex items-center justify-between gap-3 border-t px-5 py-3 text-sm">
                  <div>{ingredient.name}<p className="text-xs text-warning">{[missingPrice && tr("Brak ceny", "Missing price"), missingSupplier && tr("Brak dostawcy", "Missing supplier")].filter(Boolean).join(" · ")}</p></div>
                  <AddIngredientDialog mode="edit" ingredient={ingredient} trigger={<Button size="sm" variant="outline"><Pencil size={14}/>{tr("Edytuj", "Edit")}</Button>} />
                </div>)}
            </Panel>
            <Panel title={tr("Kluczowe surowce w pracowni", "Key ingredients")}>
              {!report.used.length ? empty : <Table>
                <TableHeader><TableRow><TableHead>{tr("Składnik", "Ingredient")}</TableHead><TableHead className="text-right">{tr("Liczba receptur", "Recipe count")}</TableHead><TableHead className="text-right">{price}</TableHead><TableHead>{supplier}</TableHead></TableRow></TableHeader>
                <TableBody>{report.used.map(({ ingredient, count }) => <TableRow key={ingredient.id}>
                  <TableCell>{ingredient.name}</TableCell><TableCell className={numeric}>{count}</TableCell>
                  <TableCell className={numeric}>{number(Number(ingredient.costPerUnit))}</TableCell><TableCell>{ingredient.supplier || "—"}</TableCell>
                </TableRow>)}</TableBody>
              </Table>}
            </Panel>
          </TabsContent>
          <TabsContent value="plans" className="mt-5 space-y-5">
            <p className="text-sm text-muted-foreground">{tr("Koszty szacowane według bieżących cen i zaplanowanych ilości.", "Estimated costs based on current prices and planned quantities.")}</p>
            {planTable(`${tr("Aktywne plany", "Active plans")} (${report.active.length})`, report.active)}
            {report.other.length > 0 && planTable(tr("Pozostałe plany", "Other plans"), report.other)}
            {planTable(`${tr("Archiwum", "Archive")} (${report.archived.length})`, report.archived, true)}
            <Panel title={tr("Najczęściej produkowane receptury", "Most frequently produced recipes")}>
              {!report.frequent.length ? empty : <Table>
                <TableHeader><TableRow><TableHead>{recipe}</TableHead><TableHead className="text-right">{tr("Wystąpienia we wszystkich planach", "Entries across all plans")}</TableHead></TableRow></TableHeader>
                <TableBody>{report.frequent.map(({name, count}, index) => <TableRow key={index}><TableCell>{name}</TableCell><TableCell className={numeric}>{count}</TableCell></TableRow>)}</TableBody>
              </Table>}
            </Panel>
          </TabsContent>
        </Tabs>}
      </div>
    </main>
  </div>;
}
