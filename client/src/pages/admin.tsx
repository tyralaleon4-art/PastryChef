import Starter from "@/components/starter";
import { TestQuarter } from "@/components/quarter";
import {History,OwnerStats,ClientFilters,LoginDates} from "@/components/owner";
import {Announcement} from "@/components/announcement";
import {matches,dateKey,endWarsaw,extendDate,type Filter,type Kind,zone} from "@shared/owner";
import {AdminAI} from "@/components/ai-usage";
import { SubscriptionInbox } from "@/components/subscription-contact";
import { PasswordInput } from "@/components/password-input";
import { addDays, addYears, endOfDay, format, parseISO } from "date-fns";
import { accessExpired, annualPlan, type SubscriptionStatus } from "@shared/subscription";
import type { User as AdminUser } from "@/hooks/use-auth";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import Sidebar from "@/components/layout/sidebar";
import Header from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Edit, Shield, User, ChefHat, Loader2, BookOpen, Utensils, Tag, Download, CheckCircle2 } from "lucide-react";
import { allergenLabels } from "@/lib/allergens";
import { useI18n } from "@/i18n";
import { enAiAdmin, plAiAdmin } from "@/i18n/ai-admin";
import IngredientDuplicates from "@/components/ingredient-duplicates";

const statusLabels = {
  pl: { trial: "Okres próbny", active: "Aktywna", expired: "Wygasła", canceled: "Anulowana" },
  en: { trial: "Trial", active: "Active", expired: "Expired", canceled: "Canceled" },
};

interface UserData {
  user: AdminUser;
  recipes: Array<{
    id: string;
    name: string;
    description: string | null;
    categoryId: string | null;
    isVegan: boolean | null;
    isGlutenFree: boolean | null;
    isLactoseFree: boolean | null;
    allergens: string[] | null;
    servings: number | null;
    prepTimeMinutes: number | null;
    difficulty: string | null;
  }>;
  ingredients: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
}

function UserFormDialog({ user, onClose }: { user?: AdminUser; onClose: () => void }) {
  const { language, t: commonT } = useI18n();
  const translations = language === "en" ? enAiAdmin : plAiAdmin;
  const t = (key: string) => translations[key] as string;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const initialExpiry = user?.subscriptionExpiresAt ? dateKey(user.subscriptionExpiresAt) : "";
  const pl = language === "pl";
  const [form, setForm] = useState({
    username: user?.username || "",
    displayName: user?.displayName || "",
    password: "",
    role: user?.role || "user",
    email: user?.email ?? "",
    status: user?.subscriptionStatus ?? "active",
    expiry: initialExpiry,
    kind:user?.accessKind??"standard",
  });
  const [isLoading, setIsLoading] = useState(false);

  const [days,setDays]=useState("7");
  const [confirming,setConfirming]=useState(false);
  const effectiveKind=form.status==='active'&&form.role==='user'?form.kind:'standard';
  function extend(trial: boolean) {
    const today = parseISO(dateKey(new Date()));
    const current = parseISO(form.expiry);
    const base = current > today ? current : today;
    setForm(f => ({ ...f, status: trial ? "trial" : "active",
      expiry: format(trial ? addDays(base, annualPlan.trialDays) : addYears(base, 1), "yyyy-MM-dd") }));
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!confirming){setConfirming(true);return;}
    setIsLoading(true);
    try {
      const payload: any = {
        username: form.username,
        displayName: form.displayName || null,
        role: form.role,
        email: form.email.trim() || null,
        subscriptionStatus: form.status,accessKind:effectiveKind,
        subscriptionExpiresAt: initialExpiry === form.expiry ? user?.subscriptionExpiresAt ?? null
          : form.expiry ? endWarsaw(form.expiry) : null,
      };
      if (form.password) payload.password = form.password;

      if (user) {
        await apiRequest("PUT", `/api/admin/users/${user.id}`, payload);
        toast({ title: t("admin.userUpdated") });
      } else {
        if (!form.password) {
          toast({ title: t("admin.passwordRequired"), variant: "destructive" });
          setIsLoading(false);
          return;
        }
        await apiRequest("POST", `/api/admin/users`, payload);
        toast({ title: t("admin.userCreated") });
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      onClose();
    } catch (err: any) {
      const msg = err.message?.includes("409") ? t("admin.usernameTaken") : t("admin.operationFailed");
      toast({ title: commonT("common.error"), description: msg, variant: "destructive" });
    } finally {
      setIsLoading(false);setConfirming(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" onChange={()=>setConfirming(false)}>
      <fieldset className="space-y-4 min-w-0" disabled={confirming}>
      <div className="space-y-2">
        <Label>{t("admin.fullName")}</Label>
        <Input
          placeholder={t("admin.fullNamePlaceholder")}
          value={form.displayName}
          onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))}
        />
      </div>
      <div className="space-y-2">
        <Label>{t("admin.username")} *</Label>
        <Input
          placeholder={t("admin.usernamePlaceholder")}
          value={form.username}
          onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
          required
        />
      </div>
      <div className="space-y-2">
        <Label>{user ? t("admin.newPassword") : `${t("admin.password")} *`}</Label>
        <PasswordInput
          placeholder={t("admin.passwordPlaceholder")}
          value={form.password}
          onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
          required={!user}
          minLength={form.password ? 6 : undefined}
        />
      </div>
      <div className="space-y-2">
        <Label>{t("admin.role")}</Label>
        <Select value={form.role} disabled={confirming} onValueChange={v => setForm(f => ({ ...f, role: v }))}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="user">{t("admin.employee")}</SelectItem>
            <SelectItem value="admin">{t("admin.administrator")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1">
        <Label htmlFor="account-email">E-mail</Label>
        <Input id="account-email" type="email" maxLength={254} value={form.email}
          onChange={e => setForm({ ...form, email: e.target.value })} />
      </div>
      <fieldset className="min-w-0 rounded-lg border bg-muted/40 p-3 space-y-3">
        <legend className="px-1 font-semibold text-sm">{pl ? "Subskrypcja" : "Subscription"}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="account-status">Status</Label>
            <Select disabled={confirming} value={form.status} onValueChange={(status: SubscriptionStatus) => setForm({ ...form, status,kind:"standard" })}>
              <SelectTrigger id="account-status"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(statusLabels[language]).map(([key, label]) =>
                  <SelectItem key={key} value={key}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 min-w-0">
            <Label htmlFor="account-expiry">{pl ? "Data wygaśnięcia" : "Expiry date"}</Label>
            <Input id="account-expiry" type="date" value={form.expiry} max="9999-12-31" onChange={e => setForm({ ...form, expiry: e.target.value })} />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button type="button" size="sm" variant="outline" onClick={() => extend(true)}>{pl ? "+30 dni (Beta / Trial)" : "+30 days (Beta / Trial)"}</Button>
          <Button type="button" size="sm" variant="outline" onClick={() => extend(false)}>{pl ? "+1 rok (Pełny dostęp)" : "+1 year (Full access)"}</Button>
        </div>
        <div className="flex gap-2 items-end"><label className="text-sm flex-1">{pl?'Liczba dni':'Days'}<Input inputMode="numeric" value={days} onChange={e=>setDays(e.target.value)}/></label>
        <Button type="button" variant="outline" disabled={!/^\d{1,4}$/.test(days)||Number(days)<1||form.expiry.startsWith('9999')} onClick={()=>setForm({...form,status:form.status==='trial'?'trial':'active',expiry:extendDate(form.expiry,Number(days))})}>{pl?'Dodaj dni':'Add days'}</Button></div>
        {form.role==='user'&&<label className="block text-sm">{pl?'Rodzaj dostępu':'Access type'}<select className="block mt-1 h-11 px-2 w-full border rounded-md bg-background" value={effectiveKind} onChange={e=>setForm({...form,kind:e.target.value as Kind,status:'active'})}><option value="standard">Standard</option><option value="paid">{pl?'Płatny':'Paid'}</option><option value="vip">VIP</option></select><span className="text-xs text-muted-foreground">{pl?'VIP i płatny aktywują dostęp. Termin nadal obowiązuje. Bez uprawnień administratora.':'VIP and paid activate access. Expiry still applies. No admin privileges.'}</span></label>}
        <p className="text-xs text-muted-foreground">{pl ? "Pusta data oznacza brak terminu wygaśnięcia." : "Leave the date blank for no expiry."}</p>
      </fieldset>
      </fieldset>
      {confirming&&<p role="status" className="bg-muted p-3 rounded-lg text-sm break-words">{pl?'Potwierdź zapis':'Confirm changes'}: @{form.username} · {form.role==='admin'?t('admin.administrator'):statusLabels[language][form.status]} · {effectiveKind==='paid'?(pl?'płatny':'paid'):effectiveKind.toUpperCase()} · {form.expiry|| (pl?'bez terminu':'no expiry')}</p>}
      <div className="flex flex-wrap gap-2 pt-2">
        <Button type="submit" className="flex-1" disabled={isLoading}>
          {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t("admin.saving")}</> : confirming?(pl?"Potwierdź":"Confirm"):user ? t("admin.saveChanges") : t("admin.createUser")}
        </Button>
        <Button type="button" variant="outline" disabled={isLoading} onClick={()=>confirming?setConfirming(false):onClose()}>{t("admin.cancel")}</Button>
      </div>
    </form>
  );
}

function UserRecipesSheet({ user, users, currentUserId, open, onClose }: {
  user: AdminUser;
  users: AdminUser[];
  currentUserId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { language } = useI18n();
  const translations = language === "en" ? enAiAdmin : plAiAdmin;
  const t = (key: string, values?: Record<string, string | number>) => {
    const entry = translations[key];
    return typeof entry === "function" ? entry(values ?? {}) : entry;
  };
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [targetUserId, setTargetUserId] = useState(currentUserId);

  const { data, isLoading } = useQuery<UserData>({
    queryKey: ["/api/admin/users", user.id, "data"],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users/${user.id}/data`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
    enabled: open,
  });

  const importAll = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/admin/users/${user.id}/import-recipes`, { targetUserId });
      return res.json() as Promise<{ imported: number; skipped: number; total: number }>;
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["/api/recipes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/ingredients"] });
      queryClient.invalidateQueries({ queryKey: ["/api/ingredient-categories"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users", targetUserId, "data"] });
      if (result.imported === 0) {
        toast({ title: t("admin.nothingToImport"), description: t("admin.allRecipesExistOnTarget") });
      } else {
        toast({
          title: t("admin.recipesCopied", { count: result.imported }),
          description: result.skipped > 0 ? t("admin.duplicatesSkipped", { count: result.skipped }) : undefined,
        });
      }
    },
    onError: () => toast({ title: t("admin.importError"), variant: "destructive" }),
  });

  const categoryMap = Object.fromEntries((data?.categories ?? []).map(c => [c.id, c.name]));
  const availableTargets = users.filter(candidate => candidate.id !== user.id);
  const selectedTarget = availableTargets.find(candidate => candidate.id === targetUserId);

  const difficultyLabel: Record<string, string> = {
    easy: t("admin.easy"),
    medium: t("admin.medium"),
    hard: t("admin.hard"),
  };

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader className="mb-4">
          <SheetTitle className="flex items-center gap-2">
            <BookOpen size={20} className="text-primary" />
            {t("admin.recipesForUser", { name: user.displayName || user.username })}
          </SheetTitle>
          <SheetDescription>{t("admin.copyHint")}</SheetDescription>
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {isLoading ? t("admin.loading") : t("admin.recipeIngredientCount", { recipes: data?.recipes.length ?? 0, ingredients: data?.ingredients.length ?? 0 })}
            </p>
            {!isLoading && (data?.recipes.length ?? 0) > 0 && (
              <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
                <Label htmlFor="recipe-transfer-target">{t("admin.copyToAccount")}</Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Select value={targetUserId} onValueChange={(value) => {
                    setTargetUserId(value);
                    importAll.reset();
                  }}>
                    <SelectTrigger id="recipe-transfer-target" data-testid="select-recipe-transfer-target" className="flex-1">
                      <SelectValue placeholder={t("admin.selectTargetAccount")} />
                    </SelectTrigger>
                    <SelectContent>
                      {availableTargets.map(candidate => (
                        <SelectItem key={candidate.id} value={candidate.id}>
                          {candidate.displayName || candidate.username}
                          {candidate.id === currentUserId ? ` (${t("admin.you")})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    onClick={() => importAll.mutate()}
                    disabled={importAll.isPending || !selectedTarget}
                    className="flex-shrink-0"
                    data-testid="button-copy-all-recipes"
                  >
                    {importAll.isPending ? (
                      <><Loader2 size={14} className="mr-2 animate-spin" />{t("admin.copying")}</>
                    ) : importAll.isSuccess ? (
                      <><CheckCircle2 size={14} className="mr-2 text-success" />{t("admin.copied")}</>
                    ) : (
                      <><Download size={14} className="mr-2" />{t("admin.copyAll")}</>
                    )}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">{t("admin.copyHint")}</p>
              </div>
            )}
          </div>
        </SheetHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="animate-spin text-muted-foreground" size={28} />
          </div>
        ) : !data?.recipes.length ? (
          <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
            <Utensils size={40} className="text-muted-foreground/40" />
             <p className="text-muted-foreground">{t("admin.noUserRecipes")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {data.recipes.map(recipe => (
              <div key={recipe.id} className="border rounded-lg p-4 bg-card hover:bg-muted/20 transition-colors">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Utensils size={15} className="text-primary flex-shrink-0" />
                    <span className="font-medium truncate">{recipe.name}</span>
                  </div>
                  <div className="flex gap-1 flex-shrink-0 flex-wrap justify-end">
                     {recipe.isVegan && <Badge variant="diet" className="text-xs">{t("admin.vegan")}</Badge>}
                     {recipe.isGlutenFree && <Badge variant="diet" className="text-xs">{t("admin.glutenFree")}</Badge>}
                     {recipe.isLactoseFree && <Badge variant="diet" className="text-xs">{t("admin.lactoseFree")}</Badge>}
                  </div>
                </div>

                {recipe.description && (
                  <p className="text-sm text-muted-foreground mb-2 line-clamp-2">{recipe.description}</p>
                )}

                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {recipe.categoryId && categoryMap[recipe.categoryId] && (
                    <span className="flex items-center gap-1">
                      <Tag size={11} />
                      {categoryMap[recipe.categoryId]}
                    </span>
                  )}
                  {recipe.servings && (
                     <span>{recipe.servings} {t("admin.servings")}</span>
                  )}
                  {recipe.prepTimeMinutes && (
                    <span>{recipe.prepTimeMinutes} min</span>
                  )}
                  {recipe.difficulty && (
                    <span className="capitalize">{difficultyLabel[recipe.difficulty] ?? recipe.difficulty}</span>
                  )}
                  {recipe.allergens && recipe.allergens.length > 0 && (
                     <span className="text-allergen">{t("admin.allergens", { allergens: allergenLabels(recipe.allergens, t).join(", ") })}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function Admin() {
  const { language, t: commonT } = useI18n();
  const translations = language === "en" ? enAiAdmin : plAiAdmin;
  const t = (key: string, values?: Record<string, string | number>) => {
    const entry = translations[key];
    return typeof entry === "function" ? entry(values ?? {}) : entry;
  };
  const { user: currentUser, isAdmin } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [recipesUser, setRecipesUser] = useState<AdminUser | null>(null);
  const [recipesOpen, setRecipesOpen] = useState(false);

  const [filter,select]=useState<Filter>('all');
  const [search,setSearch]=useState('');
  if (!isAdmin) {
    setLocation("/");
    return null;
  }

  const { data: users = [], isLoading, isError } = useQuery<AdminUser[]>({
    queryKey: ["/api/admin/users"],staleTime:0,refetchInterval:60000,
  });

  const deleteUser = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/admin/users/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: t("admin.userDeleted") });
    },
    onError: (err: any) => {
      const msg = err.message?.includes("400") ? t("admin.cannotDeleteOwnAccount") : t("admin.deleteUserFailed");
      toast({ title: commonT("common.error"), description: msg, variant: "destructive" });
    },
  });

  const clients=users.filter(u=>matches(u,filter,search)).sort((a,b)=>filter==='soon'?Date.parse(a.subscriptionExpiresAt!)-Date.parse(b.subscriptionExpiresAt!):Date.parse(b.createdAt||'')-Date.parse(a.createdAt||''));

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-y-auto pb-24 md:pb-0">
        <Header
          title={t("admin.title")}
          subtitle={t("admin.subtitle")}
          action={
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button><Plus size={16} className="mr-2" />{t("admin.addUser")}</Button>
              </DialogTrigger>
              <DialogContent className="grid-cols-1 max-h-[90dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>{t("admin.createNewUser")}</DialogTitle>
                </DialogHeader>
                <UserFormDialog onClose={() => setCreateOpen(false)} />
              </DialogContent>
            </Dialog>
          }
        />

        <div className="p-4 md:p-6 space-y-6">
          <Starter />
          <SubscriptionInbox users={users} edit={u=>{setEditUser(u);setEditOpen(true)}} pl={language==="pl"}/>
          {isError?<p role="alert">{language==="pl"?"Nie udało się wczytać kont":"Could not load accounts"}</p>:!isLoading&&<OwnerStats users={users} select={f=>{setSearch('');select(f);document.getElementById('client-list')?.scrollIntoView()}}/>}
          {import.meta.env.DEV && <TestQuarter pl={language==="pl"}/>}
          <Announcement editor/>
          <AdminAI users={users}/>
          <IngredientDuplicates />
          {/* User Table */}
          <Card>
            <CardHeader>
               <CardTitle id="client-list">{t("admin.allAccounts")} · {clients.length}/{users.length}</CardTitle>
               <ClientFilters filter={filter} select={select} search={search} setSearch={setSearch}/>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="animate-spin text-muted-foreground" size={24} />
                </div>
              ) : clients.length === 0 ? (
                 <p className="text-center text-muted-foreground py-8">{t("admin.noUsers")}</p>
              ) : (
                <div className="space-y-2">
                  {clients.map(u => (
                    <div
                      key={u.id}
                      className="flex flex-wrap gap-2 items-center justify-between p-4 rounded-lg border bg-card hover:bg-muted/30 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`rounded-full p-2 ${u.role === "admin" ? "bg-accent/10" : "bg-primary/10"}`}>
                          {u.role === "admin" ? (
                            <Shield size={16} className="text-accent" />
                          ) : (
                            <User size={16} className="text-primary" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {u.displayName || u.username}
                            {u.id === currentUser?.id && (
                               <span className="ml-2 text-xs text-muted-foreground">({t("admin.you")})</span>
                            )}
                          </p>
                          <p className="text-sm text-muted-foreground truncate">@{u.username}</p>
                          <LoginDates u={u}/>
                          <div className="mt-1 flex items-center flex-wrap gap-2 text-xs text-muted-foreground">
                            {u.accessKind==='vip'&&<Badge>VIP</Badge>}{u.accessKind==='paid'&&<Badge>{language==='pl'?'Płatne':'Paid'}</Badge>}
                            <Badge variant={accessExpired(u) ? "destructive" : "outline"}>
                              {u.role === "admin" ? t("admin.administrator") : statusLabels[language][accessExpired(u) && u.subscriptionStatus !== "canceled" ? "expired" : u.subscriptionStatus]}
                            </Badge>
                            {u.role === "admin" ? null : u.subscriptionExpiresAt ? `${language === "pl" ? "Do" : "Until"} ${new Date(u.subscriptionExpiresAt).toLocaleDateString(language === "pl" ? "pl-PL" : "en-GB",{timeZone:zone})}` : accessExpired(u) ? null : language === "pl" ? "Bezterminowo" : "No expiry"}
                          </div>
                        </div>
                        <Badge variant={u.role === "admin" ? "default" : "secondary"} className="ml-2 hidden sm:inline-flex">
                           {u.role === "admin" ? t("admin.administrator") : t("admin.employee")}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <History u={u} users={users}/>
                        <Button
                          variant="ghost"
                          size="icon"
                           title={t("admin.showRecipes")}
                          onClick={() => { setRecipesUser(u); setRecipesOpen(true); }}
                        >
                          <BookOpen size={16} className="text-primary" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                           title={t("admin.editUser")}
                          onClick={() => { setEditUser(u); setEditOpen(true); }}
                        >
                          <Edit size={16} />
                        </Button>
                        {u.id !== currentUser?.id && (
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                               <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" title={t("admin.deleteUser")}>
                                <Trash2 size={16} />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                 <AlertDialogTitle>{t("admin.deleteUserQuestion")}</AlertDialogTitle>
                                <AlertDialogDescription>
                                   {t("admin.deleteUserDescription", { name: u.displayName || u.username })}
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                 <AlertDialogCancel>{t("admin.cancel")}</AlertDialogCancel>
                                <AlertDialogAction
                                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                                  onClick={() => deleteUser.mutate(u.id)}
                                >
                                   {t("admin.delete")}
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="grid-cols-1 max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
             <DialogTitle>{t("admin.editUser")}</DialogTitle>
          </DialogHeader>
          {editUser && (
            <UserFormDialog user={editUser} onClose={() => { setEditOpen(false); setEditUser(null); }} />
          )}
        </DialogContent>
      </Dialog>

      {/* Recipes Sheet */}
      {recipesUser && (
        <UserRecipesSheet
          user={recipesUser}
          users={users}
          currentUserId={currentUser?.id ?? ""}
          open={recipesOpen}
          onClose={() => { setRecipesOpen(false); setRecipesUser(null); }}
        />
      )}
    </div>
  );
}
