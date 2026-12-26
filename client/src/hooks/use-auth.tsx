import type { SubscriptionStatus } from "@shared/subscription";
import { createContext, useContext, useState, useCallback, useEffect, useSyncExternalStore, ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { finishLogout, logoutState, setLogoutState, subscribeLogout } from "./logout-state";
import { apiRequest, getQueryFn } from "@/lib/queryClient";

export interface User {
  id: string;
  username: string;
  email: string | null;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt: string | null;
  displayName: string | null;
  role: string;
  accessKind?: import('@shared/owner').Kind;
  trialStartedAt?:string|null;
  convertedAt?:string|null;
  lastLoginAt?:string|null;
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
  pendingLogout: "en" | "pl" | null;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [showIntro, setShowIntro] = useState(false);
  const finishIntro = useCallback(() => setShowIntro(false), []);
  const state = useSyncExternalStore(subscribeLogout, logoutState);
  const pendingLogout = state && state !== 'done' ? (state === 'en' ? 'en' : 'pl') : null;
  const clearAccount = useCallback(() => {
    finishIntro();
    void queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: q => q.queryKey[0] !== "/api/auth/me" });
    queryClient.getMutationCache().clear();
    queryClient.setQueryData(["/api/auth/me"], null);
  }, [queryClient, finishIntro]);

  useEffect(() => {
    if (state) clearAccount();
    if (!pendingLogout) return;
    const retry = () => { void finishLogout().catch(() => { /* Keep pending screen until confirmed. */ }); };
    retry();
    const timer = window.setInterval(retry, 15000);
    window.addEventListener('online', retry);
    window.addEventListener('pageshow', retry);
    document.addEventListener('visibilitychange', retry);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', retry);
      window.removeEventListener('pageshow', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [state, pendingLogout, clearAccount]);

  const enter = (account: User) => {
    setShowIntro(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    void queryClient.cancelQueries({ queryKey: ["/api/auth/me"] });
    queryClient.setQueryData(["/api/auth/me"], account);
    setLogoutState(null);
  };

  const { data: user, isLoading } = useQuery<User | null>({
    queryKey: ["/api/auth/me"],
    enabled: !state,
    queryFn: async context => {
      if (logoutState()) return null;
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
    setLogoutState(user?.language === 'en' ? 'en' : '1');
    clearAccount();
    await finishLogout().catch(() => { /* Retried by the pending effect. */ });
  };

  return (
    <AuthContext.Provider value={{
      user: state ? null : user ?? null,
      pendingLogout,
      isLoading: !state && isLoading,
      showIntro,
      finishIntro,
      isAdmin: !state && user?.role === "admin",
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
