import type { SubscriptionStatus } from "@shared/subscription";
import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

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
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: query => query.state.data && query.state.data.role !== "admin" ? 60_000 : false,
  });

  const loginMutation = useMutation({
    mutationFn: async ({ username, password }: { username: string; password: string }) => {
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

  const logoutMutation = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/auth/logout");
    },
    onSuccess: () => {
      finishIntro();
      queryClient.setQueryData(["/api/auth/me"], null);
      queryClient.clear();
    },
  });

  const login = async (username: string, password: string) => {
    await loginMutation.mutateAsync({ username, password });
  };

  const register = async (username: string, password: string, email?: string, displayName?: string) => {
    await registerMutation.mutateAsync({ username, password, email, displayName });
  };

  const startDemo = async (language: "pl" | "en" = "pl") => {
    const response = await apiRequest("POST", "/api/auth/demo", { language });
    const demo: User = await response.json();
    await queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: q => q.queryKey[0] !== "/api/auth/me" });
    enter(demo);
  };

  const logout = async () => {
    await logoutMutation.mutateAsync();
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
