import { toast } from "@/hooks/use-toast";
import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    if (res.status === 403 && text.includes("DEMO_READ_ONLY")) {
      const message = document.documentElement.lang === "en"
        ? "Changes cannot be saved in Demo mode. Create a free account to add your own recipes."
        : "W trybie Demo nie można zapisywać zmian. Załóż darmowe konto, aby dodawać własne receptury.";
      // Display the specific reason after individual forms handle the failed request.
      window.setTimeout(() => toast({ title: message }), 0);
      throw new Error(message);
    }
    if (res.status === 402 && text.includes("SUBSCRIPTION_EXPIRED")) {
      void queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
    }
    throw new Error(`${res.status}: ${text}`);
  }
}

export async function apiRequest(
  method: string,
  url: string,
  data?: unknown | undefined,
): Promise<Response> {
  const res = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const url = queryKey[0] as string;
    const extra = queryKey.slice(1).join("/");
    const fullUrl = extra ? `${url}/${extra}` : url;
    
    const res = await fetch(fullUrl, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null;
    }

    await throwIfResNotOk(res);
    return await res.json();
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "returnNull" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
