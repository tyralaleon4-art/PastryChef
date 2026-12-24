import { useState, useEffect } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Trash2, Download, Share, RotateCcw } from "lucide-react";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/i18n";
import { apiRequest } from "@/lib/queryClient";
import { toast } from "@/hooks/use-toast";

export function RecipeTrash() {
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  const [open, setOpen] = useState(false);
  const query = useQueryClient();
  const url = "/api/recipe-data/trash";
  const list = useQuery<{ id: string; name: string; until: string }[]>({
    queryKey: [url],
    enabled: open,
    staleTime: 0,
  });
  const restore = useMutation({
    mutationFn: (id: string) => apiRequest("POST", `${url}/${id}/restore`),
    onSuccess: () => {
      for (const key of [url, "/api/recipes", "/api/stats"])
        void query.invalidateQueries({ queryKey: [key] });
      toast({ title: pl ? "Przywrócono przepis" : "Recipe restored" });
    },
    onError: () => {
      void list.refetch();
      toast({
        title: pl
          ? "Nie udało się przywrócić przepisu. Sprawdź termin."
          : "Could not restore recipe. Check the deadline.",
        variant: "destructive",
      });
    },
  });
  if (user?.isDemo) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          className="h-11 px-2"
          variant="ghost"
          aria-label={pl ? "Kosz" : "Trash"}
        >
          <Trash2 />
          <span className="hidden sm:inline">{pl ? "Kosz" : "Trash"}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[94vw] rounded-xl max-h-[85dvh] overflow-y-auto">
        <DialogTitle>{pl ? "Kosz z przepisami" : "Recipe trash"}</DialogTitle>
        <DialogDescription>
          {pl
            ? "Przez 30 dni możesz przywrócić przepis. Stary link publiczny pozostanie wyłączony."
            : "Restore a recipe within 30 days. Its old public link stays disabled."}
        </DialogDescription>
        {list.isLoading ? (
          <p>{pl ? "Wczytywanie…" : "Loading…"}</p>
        ) : list.isError ? (
          <Button onClick={() => list.refetch()}>
            {pl ? "Spróbuj ponownie" : "Retry"}
          </Button>
        ) : list.data?.length ? (
          list.data.map((item) => (
            <div
              key={item.id}
              className="flex gap-2 items-center justify-between border-t pt-3"
            >
              <div className="min-w-0 break-words">
                <strong>{item.name}</strong>
                <p className="text-sm text-muted-foreground">
                  {pl ? "Do: " : "Until: "}
                  {new Date(item.until).toLocaleString(pl ? "pl-PL" : "en-GB", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </p>
              </div>
              <Button
                size="sm"
                disabled={restore.isPending}
                onClick={() => restore.mutate(item.id)}
              >
                <RotateCcw />
                {pl ? "Przywróć" : "Restore"}
              </Button>
            </div>
          ))
        ) : (
          <p>
            {pl ? "Brak przepisów do przywrócenia." : "No recipes to restore."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RecipeExport() {
  const pl = useI18n().language === "pl";
  const { user } = useAuth();
  const [file, setFile] = useState<File>();
  const [href, setHref] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setHref(url);
      return () => URL.revokeObjectURL(url);
    }
    setHref("");
  }, [file]);
  if (!user || user.isDemo) return null;
  async function prepare() {
    setBusy(true);
    setError(false);
    setFile(undefined);
    try {
      const res = await apiRequest("GET", "/api/recipe-data/export");
      if (!res.headers.get("content-type")?.includes("application/json"))
        throw new Error();
      setFile(
        new File(
          [await res.blob()],
          `Pastry-Pro-${new Date().toISOString().slice(0, 10)}.json`,
          { type: "application/json" },
        ),
      );
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="p-5 space-y-3 bg-card border rounded-xl">
      <h2 className="font-semibold">
        {pl
          ? "Eksport receptur i składników"
          : "Export recipes and ingredients"}
      </h2>
      <p className="text-sm text-muted-foreground">
        {pl
          ? "Prywatny plik JSON zawiera wszystkie zapisane przepisy (także nieaktywne), składniki, ceny, kategorie i powiązania z półproduktami. Przechowuj go w bezpiecznym miejscu."
          : "Your private JSON file includes all saved recipes (including inactive ones), ingredients, prices, categories and sub-recipe links. Keep it somewhere safe."}
      </p>
      <div className="flex gap-2 flex-wrap">
        <Button onClick={prepare} variant="outline" disabled={busy}>
          {busy ? "…" : pl ? "Przygotuj eksport" : "Prepare export"}
        </Button>
        {file && href && (
          <>
            <Button asChild>
              <a href={href} download={file.name}>
                <Download />
                {pl ? "Pobierz" : "Download"}
              </a>
            </Button>
            {navigator.canShare?.({ files: [file] }) && (
              <Button
                onClick={async () => {
                  try {
                    await navigator.share({ files: [file] });
                  } catch (e) {
                    if ((e as Error).name !== "AbortError") setError(true);
                  }
                }}
              >
                <Share />
                {pl ? "Udostępnij" : "Share"}
              </Button>
            )}
          </>
        )}
      </div>
      {file && (
        <p role="status" className="text-sm">
          {pl
            ? "Plik gotowy. Na iPhonie wybierz „Zachowaj w Plikach” w menu udostępniania lub pobierz plik."
            : "File ready. On iPhone choose Save to Files in the share menu or download the file."}
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {pl
            ? "Operacja nie powiodła się. Spróbuj ponownie."
            : "Operation failed. Please try again."}
        </p>
      )}
    </section>
  );
}
