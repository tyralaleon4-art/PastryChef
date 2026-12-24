import type { SubscriptionStatus } from "@shared/subscription";
import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { apiRequest, getQueryFn } from "@/lib/queryClient";

// Do not restore a session after an offline sign-out. Retry before the next auth request.
const pendingKey = "pastry-logout-pending";
let pending = false;
let closing: Promise<void> | undefined;
function markPending(value: boolean) {
  pending = value;
  try {
    if (value) localStorage.setItem(pendingKey, "1");
    else localStorage.removeItem(pendingKey);
  } catch { /* In-memory state still protects this tab. */ }
}
async function finishLogout() {
  if (closing) return closing;
  if (!pending) {
    try { if (!localStorage.getItem(pendingKey)) return; } catch { return; }
  }
  closing = apiRequest("POST", "/api/auth/logout")
    .then(() => markPending(false))
    .finally(() => { closing = undefined; });
  return closing;
}

export interface User {
  id: string;
  username: string;
  email: string | null;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  displayName: string | null;
  role: string;
  isDemo?: boolean;
  createdAt: string | null;
  language: "pl" | "en" | null;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAdmin: boolean;
  showIntro: boolean;
  finishIntro: () => void;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, email?: string, displayName?: string) => Promise<void>;
  startDemo: (language?: "pl" | "en") => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [showIntro, setShowIntro] = useState(false);
  const finishIntro = useCallback(() => setShowIntro(false), []);
  const enter = (account: User) => {
    setShowIntro(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    queryClient.setQueryData(["/api/auth/me"], account);
  };

  const { data: user, isLoading } = useQuery<User | null>({
    queryKey: ["/api/auth/me"],
    queryFn: async context => {
      try { await finishLogout(); } catch { return null; }
      return getQueryFn<User | null>({ on401: "returnNull" })(context);
    },
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: query => query.state.data && query.state.data.role !== "admin" ? 60_000 : false,
  });

  const loginMutation = useMutation({
    mutationFn: async ({ username, password }: { username: string; password: string }) => {
      await finishLogout();
      const res = await apiRequest("POST", "/api/auth/login", { username, password });
      return res.json();
    },
    onSuccess: (data) => {
      enter(data);
      // Invalidate everything EXCEPT /api/auth/me to avoid a race condition where
      // the refetch arrives before the session is fully persisted in the DB
      queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== "/api/auth/me",
      });
    },
  });

  const registerMutation = useMutation({
    mutationFn: async ({ username, password, email, displayName }: { username: string; password: string; email?: string; displayName?: string }) => {
      await finishLogout();
      const res = await apiRequest("POST", "/api/auth/register", { username, password, email, displayName });
      return res.json();
    },
    onSuccess: (data) => {
      enter(data);
      queryClient.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== "/api/auth/me",
      });
    },
  });

  const login = async (username: string, password: string) => {
    await loginMutation.mutateAsync({ username, password });
  };

  const register = async (username: string, password: string, email?: string, displayName?: string) => {
    await registerMutation.mutateAsync({ username, password, email, displayName });
  };

  const startDemo = async (language: "pl" | "en" = "pl") => {
    await finishLogout();
    const response = await apiRequest("POST", "/api/auth/demo", { language });
    const demo: User = await response.json();
    await queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: q => q.queryKey[0] !== "/api/auth/me" });
    enter(demo);
  };

  const logout = async () => {
    markPending(true);
    finishIntro();
    await queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: q => q.queryKey[0] !== "/api/auth/me" });
    queryClient.getMutationCache().clear();
    queryClient.setQueryData(["/api/auth/me"], null);
    try {
      await finishLogout();
    } catch {
      toast({ variant: "destructive", title: user?.language === "en"
        ? "Signed out locally. Reconnect and refresh to end the server session."
        : "Wylogowano lokalnie. Po odzyskaniu połączenia odśwież stronę, aby zakończyć sesję na serwerze." });
    }
  };

  return (
    <AuthContext.Provider value={{
      user: user ?? null,
      isLoading,
      showIntro,
      finishIntro,
      isAdmin: user?.role === "admin",
      login,
      register,
      startDemo,
      logout,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
