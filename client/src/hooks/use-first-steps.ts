import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Progress, Action } from "@shared/first-steps";
import { useAuth } from "./use-auth";
import { useToast } from "./use-toast";
import { useI18n } from "@/i18n";
export function useFirstSteps() {
  const { user } = useAuth();
  const client = useQueryClient();
  const { toast } = useToast();
  const pl = useI18n().language === "pl";
  const url = "/api/first-steps",
    queryKey = [url, user?.id];
  const enabled = !!user && !user.isDemo && user.role !== "demo";
  const query = useQuery<Progress>({
    queryKey,
    enabled,
    staleTime: 10000,
    queryFn: async ({ signal }) => {
      const r = await fetch(url, {
        headers: { "X-Account": user!.id },
        signal,
      });
      if (!r.ok) throw Error();
      return r.json();
    },
  });
  const update = useMutation({
    mutationFn: async (a: Action) => {
      const r = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-Account": user!.id },
        body: JSON.stringify(a),
      });
      if (!r.ok) throw Error();
    },
    onSuccess: () => client.invalidateQueries({ queryKey }),
    onError: () => {
      client.invalidateQueries({ queryKey: ["/api/ingredients"] });
      toast({
        variant: "destructive",
        title: pl
          ? "Nie zapisano postępu. Sprawdź dane i ponów."
          : "Progress not saved. Check the data and retry.",
      });
    },
  });
  return { enabled, query, update };
}
