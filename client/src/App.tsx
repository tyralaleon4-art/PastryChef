import { Switch, Route } from "wouter";
import { Component, ReactNode, Suspense, lazy } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Loader2, AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import BottomNav from "@/components/layout/bottom-nav";
import { I18nProvider } from "@/i18n";

const PublicRecipe = lazy(() => import("@/pages/public-recipe"));
const Dashboard = lazy(() => import("@/pages/dashboard"));
const Recipes = lazy(() => import("@/pages/recipes"));
const Ingredients = lazy(() => import("@/pages/ingredients"));
const Calculator = lazy(() => import("@/pages/calculator"));
const ProductionPlan = lazy(() => import("@/pages/production-plan"));
const Reports = lazy(() => import("@/pages/reports"));
const AIChat = lazy(() => import("@/pages/ai-chat"));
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
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <PageLoader />;
  }

  if (!user) {
    return (
      <Suspense fallback={<PageLoader />}>
        <Login />
      </Suspense>
    );
  }

  return (
    <>
      <Suspense fallback={<PageLoader />}>
        <Switch>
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
}

// ─── App ───────────────────────────────────────────────────────────────────────
function App() {
  if (window.location.pathname.startsWith("/share/")) {
    return <ErrorBoundary><Suspense fallback={<PageLoader />}>
      <PublicRecipe token={window.location.pathname.slice(7).replace(/\/$/, "")} />
    </Suspense></ErrorBoundary>;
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
