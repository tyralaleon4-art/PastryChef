import { MySubscription } from "@/components/subscription";
import { DemoBanner } from "@/components/demo-banner";
import { accessExpired } from "@shared/subscription";
import { Switch, Route, Redirect } from "wouter";
import { useState, useEffect, Component, ReactNode, Suspense, lazy } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Loader2, AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import BottomNav from "@/components/layout/bottom-nav";
import { I18nProvider } from "@/i18n";

const Legal = lazy(() => import("@/pages/legal"));
const VerifyEmail = lazy(() => import("@/pages/verify-email"));
const ResetPassword = lazy(() => import("@/pages/reset-password"));
const PublicRecipe = lazy(() => import("@/pages/public-recipe"));
const Dashboard = lazy(() => import("@/pages/dashboard"));
const Recipes = lazy(() => import("@/pages/recipes"));
const Ingredients = lazy(() => import("@/pages/ingredients"));
const Calculator = lazy(() => import("@/pages/calculator"));
const ProductionPlan = lazy(() => import("@/pages/production-plan"));
const Reports = lazy(() => import("@/pages/reports"));
const AIChat = lazy(() => import("@/pages/ai-chat"));
const Landing = lazy(() => import("@/pages/landing"));
const Login = lazy(() => import("@/pages/login"));
const Admin = lazy(() => import("@/pages/admin"));
const Settings = lazy(() => import("@/pages/settings"));
const NotFound = lazy(() => import("@/pages/not-found"));

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="animate-spin text-primary" size={32} />
    </div>
  );
}

// ─── Error Boundary ────────────────────────────────────────────────────────────
interface EBState { hasError: boolean }
class ErrorBoundary extends Component<{ children: ReactNode }, EBState> {
  state: EBState = { hasError: false };
  static getDerivedStateFromError(): EBState {
    return { hasError: true };
  }
  componentDidCatch(error: Error) {
    console.error("Application error boundary caught:", error);
  }
  render() {
    if (this.state.hasError) {
      const isEnglish = document.documentElement.lang === "en";
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-6">
          <div className="max-w-md w-full text-center space-y-4">
            <AlertTriangle className="mx-auto text-destructive" size={48} />
            <h1 className="text-xl font-bold">
              {isEnglish ? "Something went wrong" : "Coś poszło nie tak"}
            </h1>
            <p className="text-muted-foreground text-sm">
              {isEnglish
                ? "An unexpected error occurred while displaying this view. Refresh the page to continue."
                : "Wystąpił nieoczekiwany błąd podczas wyświetlania tej strony. Odśwież stronę, aby kontynuować."}
            </p>
            <Button onClick={() => window.location.reload()} className="gap-2">
              <RefreshCw size={16} />
              {isEnglish ? "Refresh page" : "Odśwież stronę"}
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ─── Protected Router ──────────────────────────────────────────────────────────
function ProtectedRouter() {
  const { user, isLoading, pendingLogout, logout } = useAuth();
  const [, refresh] = useState(0);
  const [failed, setFailed] = useState(false);
  const expires = user?.subscriptionExpiresAt;
  useEffect(() => {
    if (!expires) return;
    let timer: number;
    function schedule() {
      const remaining = Date.parse(expires!) - Date.now();
      if (remaining < 0) refresh(n => n + 1);
      else if (Number.isFinite(remaining)) timer = window.setTimeout(schedule, Math.min(remaining + 1, 2_000_000_000));
    }
    schedule();
    const tick = () => refresh(n => n + 1);
    const interval = window.setInterval(tick, 30000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearTimeout(timer);clearInterval(interval);document.removeEventListener('visibilitychange', tick); };
  }, [expires]);

  // Bundled here: the landing page chunk may not be available offline.
  if (pendingLogout) {
    return <main className="min-h-screen login-bg grid place-items-center px-6">
      <section role="status" className="max-w-sm text-center space-y-3">
        <h1 className="text-xl font-bold">{pendingLogout === 'en' ? 'Signed out on this device' : 'Wylogowano na tym urządzeniu'}</h1>
        <p>{pendingLogout === 'en' ? 'Waiting for the server to confirm. We’ll retry automatically when connected.' : 'Czekamy na potwierdzenie z serwera. Po odzyskaniu połączenia automatycznie ponowimy próbę.'}</p>
      </section>
    </main>;
  }

  if (isLoading) {
    return <PageLoader />;
  }

  if (!user) {
    return (
      <Suspense fallback={<PageLoader />}>
        <Switch>
          <Route path="/" component={Landing} />
          <Route path="/login" component={Login} />
          <Route path="/register" component={Login} />
          <Route><Redirect to="/" /></Route>
        </Switch>
      </Suspense>
    );
  }

  if (accessExpired(user)) {
    const pl = user.language !== "en";
    return <main className="min-h-screen login-bg grid place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-2xl border bg-card p-7 sm:p-10 text-center shadow-sm space-y-5">
        <img src="/logo-pastry-pro-dark.png?v=2" alt="" className="mx-auto size-14 rounded-xl" />
        <h1 className="text-xl font-bold break-all">Pastry Pro · @{user.username}</h1>
        <MySubscription key={user.id}/>
        <Button variant="outline" className="w-full" onClick={()=>window.location.reload()}><RefreshCw/>{pl?'Sprawdź dostęp':'Check access'}</Button>
        <Button className="w-full" onClick={() => logout().catch(() => setFailed(true))}>{pl ? "Wyloguj się" : "Log out"}</Button>
        {failed && <p role="alert">{pl ? "Nie udało się wylogować. Spróbuj ponownie." : "Could not log out. Please try again."}</p>}
      </section>
    </main>;
  }

  const pages = (
    <>
      <Suspense fallback={<PageLoader />}>
        <Switch>
          <Route path="/login"><Redirect to="/" /></Route>
          <Route path="/register"><Redirect to="/" /></Route>
          <Route path="/" component={Dashboard} />
          <Route path="/recipes" component={Recipes} />
          <Route path="/ingredients" component={Ingredients} />
          <Route path="/calculator" component={Calculator} />
          <Route path="/production-plan" component={ProductionPlan} />
          <Route path="/reports" component={Reports} />
          <Route path="/ai-chat" component={AIChat} />
          <Route path="/admin" component={Admin} />
          <Route path="/settings" component={Settings} />
          <Route component={NotFound} />
        </Switch>
      </Suspense>
      <BottomNav />
    </>
  );
  if (!user.isDemo) return pages;
  return <div className="demo-layout">
    <DemoBanner />
    <div className="demo-pages">{pages}</div>
  </div>;
}

// ─── App ───────────────────────────────────────────────────────────────────────
function App() {
  if (window.location.pathname.startsWith("/share/")) {
    return <ErrorBoundary><Suspense fallback={<PageLoader />}>
      <PublicRecipe token={window.location.pathname.slice(7).replace(/\/$/, "")} />
    </Suspense></ErrorBoundary>;
  }
  if (window.location.pathname === "/regulamin" || window.location.pathname === "/prywatnosc") {
    return <ErrorBoundary><Suspense fallback={<PageLoader />}>
      <Legal kind={window.location.pathname === "/regulamin" ? "terms" : "privacy"} />
    </Suspense></ErrorBoundary>;
  }
  if (window.location.pathname === "/verify-email") {
    return <ErrorBoundary><Suspense fallback={<PageLoader />}><VerifyEmail /></Suspense></ErrorBoundary>;
  }
  if (window.location.pathname === "/reset-password") {
    return <ErrorBoundary><Suspense fallback={<PageLoader />}><ResetPassword /></Suspense></ErrorBoundary>;
  }
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ErrorBoundary>
            <AuthProvider>
              <I18nProvider>
                <Toaster />
                <ProtectedRouter />
              </I18nProvider>
            </AuthProvider>
          </ErrorBoundary>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
