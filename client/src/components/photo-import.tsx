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
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const query = useQueryClient();
  if (user?.isDemo) return null;
  function saved() {
    for (const url of ["/api/recipes", "/api/ingredients", "/api/stats"])
      void query.invalidateQueries({ queryKey: [url] });
    setSaving(false);
    setOpen(false);
    toast({ title: pl ? "Zapisano przepis ze zdjęcia" : "Recipe imported" });
  }
  return (
    <Dialog open={open} onOpenChange={(value) => !saving && setOpen(value)}>
      <DialogTrigger asChild>
        <Button variant="outline" className="max-sm:flex-1 px-3">
          <ScanLine />
          {pl ? "Ze zdjęcia" : "From photo"}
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
          <DialogDescription>
            {pl
              ? "Wybierz jedną stronę. Zdjęcie trafi do OpenAI dopiero po kliknięciu „Odczytaj”. Pastry Pro nie zapisuje zdjęcia."
              : "Choose one page. The photo is sent to OpenAI only when you select “Read photo”. Pastry Pro does not save the photo."}
          </DialogDescription>
          <PhotoPicker
            pl={pl}
            saving={saving}
            setSaving={setSaving}
            saved={saved}
          />
          <Button
            variant="ghost"
            disabled={saving}
            onClick={() => setOpen(false)}
          >
            {pl ? "Anuluj" : "Cancel"}
          </Button>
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
function PhotoPicker(props: Props) {
  const { pl } = props;
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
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
        <div className="grid grid-cols-2 gap-2">
          <input
            hidden
            type="file"
            ref={camera}
            accept="image/*"
            capture="environment"
            onChange={(e) => pick(e.target)}
          />
          <input
            hidden
            type="file"
            ref={gallery}
            accept="image/*"
            onChange={(e) => pick(e.target)}
          />
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => camera.current?.click()}
          >
            <Camera />
            {pl ? "Aparat" : "Camera"}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => gallery.current?.click()}
          >
            <ImagePlus />
            {pl ? "Galeria" : "Gallery"}
          </Button>
        </div>
      )}
      {preview && (
        <details open={!draft} className="rounded-lg bg-muted p-3 text-sm">
          <summary className="cursor-pointer font-semibold">
            {pl ? "Podgląd zdjęcia" : "Preview photo"}
          </summary>
          <img
            className="mt-2 mx-auto"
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
