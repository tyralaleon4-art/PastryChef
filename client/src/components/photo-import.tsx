import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, ScanLine, Loader2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/i18n";
import { toast } from "@/hooks/use-toast";
import { preparePhoto } from "@/lib/recipe-photo";
import { photoRead, type PhotoRead } from "@shared/photo-recipe";
import type { Ingredient } from "@shared/schema";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { PhotoReview } from "./photo-review";

export function PhotoImport() {
  const pl = useI18n().language === "pl";
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(value) => !saving && setOpen(value)}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-testid="import-recipe-photo"
          className="min-h-11 border-secondary/50 text-primary bg-card px-3 max-sm:grow"
        >
          <Camera className="text-secondary" />
          {pl ? "Przepis ze zdjęcia" : "Recipe from photo"}
        </Button>
      </DialogTrigger>
      {open && (
        <DialogContent
          className="max-w-2xl max-h-[88dvh] w-[95vw] rounded-xl overflow-y-auto block p-4 sm:p-6 space-y-4"
          onPointerDownOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogTitle className="pr-6">
            {pl ? "Importuj przepis ze zdjęcia" : "Import recipe from photo"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {pl ? "Wybierz źródło zdjęcia" : "Choose a photo source"}
          </DialogDescription>
          <PhotoPanel
            saving={saving}
            setSaving={setSaving}
            close={() => setOpen(false)}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

type Props = {
  pl: boolean;
  saving: boolean;
  setSaving: (v: boolean) => void;
  saved: () => void;
};
export function PhotoPanel({
  saving,
  setSaving,
  close,
}: Pick<Props, "saving" | "setSaving"> & { close: (saved: boolean) => void }) {
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  const query = useQueryClient();
  function saved() {
    for (const url of ["/api/recipes", "/api/ingredients", "/api/stats"])
      void query.invalidateQueries({ queryKey: [url] });
    setSaving(false);
    close(true);
    toast({ title: pl ? "Zapisano przepis ze zdjęcia" : "Recipe imported" });
  }
  return (
    <div
      className="space-y-4 pb-[env(safe-area-inset-bottom)]"
      data-vaul-no-drag=""
    >
      {user?.isDemo ? (
        <p className="rounded-lg bg-muted p-4 text-sm" role="status">
          {pl
            ? "W trybie demo nie można wysyłać zdjęć. Zaloguj się na własne konto lub załóż darmowe konto, aby importować przepisy."
            : "Photo uploads are unavailable in demo mode. Sign in or create a free account to import recipes."}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {pl
              ? "Zrób zdjęcie jednej strony lub wybierz je z galerii. Dopiero „Odczytaj przez AI” wyśle zdjęcie do OpenAI. Pastry Pro nie zapisuje zdjęcia."
              : "Take a photo of one page or choose it from your library. Only “Read photo with AI” sends it to OpenAI. Pastry Pro does not save the photo."}
          </p>
          <PhotoPicker
            pl={pl}
            saving={saving}
            setSaving={setSaving}
            saved={saved}
          />
        </>
      )}
      <Button type="button" variant="ghost" disabled={saving} onClick={() => close(false)}>
        {pl ? "Anuluj" : "Cancel"}
      </Button>
    </div>
  );
}

function PhotoPicker(props: Props) {
  const { pl } = props;
  const [photo, setPhoto] = useState<Blob>();
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<PhotoRead>();
  const request = useRef<AbortController>();
  const catalog = useQuery<Ingredient[]>({
    queryKey: ["/api/ingredients"],
    staleTime: 0,
  });
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!photo) return;
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  async function pick(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    input.value = "";
    setError("");
    setBusy(true);
    setPhoto(undefined);
    setPreview("");
    try {
      setPhoto(await preparePhoto(file));
    } catch {
      setError(
        pl
          ? "Nie udało się otworzyć zdjęcia. Wybierz JPG, PNG lub WebP do 25 MB."
          : "Could not open photo. Choose JPG, PNG or WebP up to 25 MB.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function read() {
    if (!photo || busy) return;
    setBusy(true);
    setError("");
    request.current = new AbortController();
    try {
      const res = await fetch("/api/ai/recipe-photo", {
        method: "POST",
        body: photo,
        signal: request.current.signal,
      });
      if (res.status === 422)
        return setError(
          pl
            ? "Nie rozpoznano przepisu. Zrób ostrzejsze zdjęcie całej strony."
            : "No readable recipe. Try a clearer photo of the full page.",
        );
      if (res.status === 429)
        return setError(
          pl
            ? "Wyczerpano limit AI. Spróbuj później."
            : "AI usage limit reached. Try later.",
        );
      if (!res.ok) throw new Error();
      setDraft(photoRead.parse(await res.json()));
    } catch {
      setError(
        pl
          ? "Odczyt nie powiódł się. Sprawdź połączenie i spróbuj ponownie."
          : "Could not read photo. Check your connection and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!draft && (
        <div className="grid grid-cols-2 gap-3">
          {(["camera", "gallery"] as const).map((source) => {
            const camera = source === "camera";
            const label = camera
              ? pl
                ? "Zrób zdjęcie"
                : "Take photo"
              : pl
                ? "Wybierz zdjęcie"
                : "Choose photo";
            const Icon = camera ? Camera : ImagePlus;
            // The native picker receives the tap directly, including in an iOS home-screen app.
            return (
              <label
                key={source}
                className={`relative flex min-h-24 flex-col items-center justify-center gap-2 overflow-hidden rounded-xl border border-secondary/40 bg-card px-1 text-center text-sm font-semibold focus-within:ring-2 focus-within:ring-ring ${busy ? "opacity-50" : ""}`}
              >
                <Icon className="size-6 text-secondary" aria-hidden="true" />
                {label}
                <input
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  type="file"
                  aria-label={label}
                  accept="image/*"
                  capture={camera ? "environment" : undefined}
                  disabled={busy}
                  data-testid={`recipe-photo-${source}`}
                  onChange={(e) => pick(e.target)}
                />
              </label>
            );
          })}
        </div>
      )}
      {preview && (
        <details open={!draft} className="rounded-lg bg-muted p-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            {pl ? "Podgląd zdjęcia" : "Preview photo"}
          </summary>
          <img
            className="mt-2 mx-auto max-h-[35dvh] object-contain"
            src={preview}
            alt={pl ? "Zdjęcie przepisu" : "Recipe photo"}
          />
        </details>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {!draft && (
        <Button className="w-full" disabled={!photo || busy} onClick={read}>
          {busy ? <Loader2 className="animate-spin" /> : <ScanLine />}
          {busy
            ? pl
              ? "Przetwarzanie…"
              : "Processing…"
            : pl
              ? "Odczytaj przez AI"
              : "Read photo with AI"}
        </Button>
      )}
      {draft &&
        (catalog.data ? (
          <PhotoReview {...props} draft={draft} catalog={catalog.data} />
        ) : (
          <Button variant="outline" onClick={() => catalog.refetch()}>
            {pl ? "Wczytaj bazę składników" : "Load ingredient catalog"}
          </Button>
        ))}
    </>
  );
}
