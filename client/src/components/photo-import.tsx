import { InvoiceReview } from "./invoice-review";
import { invoiceRead, type Invoice } from "@shared/invoice";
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

export function PhotoImport({
  invoice = false,
  onImported,
}: { invoice?: boolean; onImported?: (ids: string[]) => void } = {}) {
  const pl = useI18n().language === "pl";
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(value) => !saving && setOpen(value)}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-testid={invoice ? "import-invoice" : "import-recipe-photo"}
          className="min-h-11 border-secondary/50 text-primary bg-card px-3 max-sm:grow"
        >
          <Camera className="text-secondary" />
          {invoice
            ? pl
              ? "Importuj fakturę"
              : "Import invoice"
            : pl
              ? "Przepis ze zdjęcia"
              : "Recipe from photo"}
        </Button>
      </DialogTrigger>
      {open && (
        <DialogContent
          className="max-w-2xl max-h-[88dvh] w-[95vw] rounded-xl overflow-y-auto block p-4 sm:p-6 space-y-4"
          onPointerDownOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogTitle className="pr-6">
            {invoice
              ? pl
                ? "Importuj fakturę"
                : "Import invoice"
              : pl
                ? "Importuj przepis ze zdjęcia"
                : "Import recipe from photo"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {pl ? "Wybierz źródło zdjęcia" : "Choose a photo source"}
          </DialogDescription>
          <PhotoPanel
            onImported={onImported}
            invoice={invoice}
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
  invoice?: boolean;
  pl: boolean;
  saving: boolean;
  setSaving: (v: boolean) => void;
  saved: (ids?: string[]) => void;
};
export function PhotoPanel({
  onImported,
  invoice = false,
  saving,
  setSaving,
  close,
}: Pick<Props, "invoice" | "saving" | "setSaving"> & {
  onImported?: (ids: string[]) => void;
  close: (saved: boolean) => void;
}) {
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  const query = useQueryClient();
  function saved(ids: string[] = []) {
    if (invoice) onImported?.(ids);
    if (!invoice)
      for (const url of ["/api/recipes", "/api/ingredients", "/api/stats"])
        void query.invalidateQueries({ queryKey: [url] });
    setSaving(false);
    close(true);
    toast({
      title: invoice
        ? pl
          ? "Zapisano wybrane ceny. Sprawdź wyceny w Przepisach."
          : "Prices saved. Check updated costs in Recipes."
        : pl
          ? "Zapisano przepis ze zdjęcia"
          : "Recipe imported",
    });
  }
  return (
    <div
      className="space-y-4 pb-[env(safe-area-inset-bottom)]"
      data-vaul-no-drag=""
    >
      {user?.isDemo ? (
        <p className="rounded-lg bg-muted p-4 text-sm" role="status">
          {pl
            ? "W trybie demo nie można wysyłać zdjęć. Zaloguj się na własne konto lub załóż darmowe konto, aby importować zdjęcia."
            : "Photo uploads are unavailable in demo mode. Sign in or create a free account to import photos."}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {pl
              ? "Zrób zdjęcie jednej strony lub wybierz je z galerii. Dopiero „Odczytaj przez AI” wyśle zdjęcie do OpenAI. Pastry Pro nie zapisuje zdjęcia."
              : "Take a photo of one page or choose it from your library. Only “Read photo with AI” sends it to OpenAI. Pastry Pro does not save the photo."}
          </p>
          {invoice && (
            <p className="text-sm font-medium">
              {pl
                ? "Zasłoń dane kontrahentów. Pokaż tabelę pozycji, nagłówki i walutę PLN. Zaimportuj każdą stronę osobno."
                : "Cover buyer and supplier details. Include column headers and PLN currency. Import one page at a time."}
            </p>
          )}
          <PhotoPicker
            invoice={invoice}
            pl={pl}
            saving={saving}
            setSaving={setSaving}
            saved={saved}
          />
        </>
      )}
      <Button
        type="button"
        variant="ghost"
        disabled={saving}
        onClick={() => close(false)}
      >
        {pl ? "Anuluj" : "Cancel"}
      </Button>
    </div>
  );
}

function PhotoPicker(props: Props) {
  const { pl, invoice } = props;
  const kind = invoice ? "invoice" : "recipe";
  const readId=useRef("");
  const started = useRef(0);
  const [photo, setPhoto] = useState<Blob>();
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<PhotoRead | Invoice>();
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
    started.current = performance.now();
    input.value = "";
    setError("");
    setBusy(true);
    readId.current=crypto.randomUUID();
    setPhoto(undefined);
    setPreview("");
    try {
      setPhoto(await preparePhoto(file, invoice));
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
    const ctrl = (request.current = new AbortController());
    const timeout = setTimeout(() => ctrl.abort("timeout"), 96000);
    try {
      const res = await fetch(`/api/ai/${kind}-photo`, {
        method: "POST",
        headers:{"Idempotency-Key":readId.current},
        body: photo,
        signal: ctrl.signal,
      });
      if (res.status === 422 && invoice)
        return setError(
          pl
            ? "Nie odczytano faktury w PLN. Sprawdź zdjęcie i walutę."
            : "Could not read a PLN invoice. Check photo and currency.",
        );
      if (res.status === 422)
        return setError(
          pl
            ? "Nie rozpoznano przepisu. Zrób ostrzejsze zdjęcie całej strony."
            : "No readable recipe. Try a clearer photo of the full page.",
        );
      if(res.status===409)return setError(pl?"To zdjęcie już wysłano. Ponów za chwilę lub wybierz plik ponownie.":"Photo already submitted. Retry shortly or reselect the file.");
      if (res.status === 429)
        return setError(
          pl
            ? "Wyczerpano limit AI. Spróbuj później."
            : "AI usage limit reached. Try later.",
        );
      if (!res.ok) throw new Error();
      const body = await res.json();
      if (!ctrl.signal.aborted)
        setDraft(invoice ? invoiceRead.parse(body) : photoRead.parse(body));
    } catch {
      if (ctrl.signal.aborted && ctrl.signal.reason !== "timeout") return;
      setError(
        pl
          ? "Odczyt nie powiódł się. Sprawdź połączenie i spróbuj ponownie."
          : "Could not read photo. Check your connection and retry.",
      );
    } finally {
      clearTimeout(timeout);
      request.current = undefined;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (draft && catalog.data && started.current) {
      performance.measure(`${kind}-selection-to-review`, {
        start: started.current,
      });
      started.current = 0;
    }
  }, [draft, catalog.data, kind]);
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
                  data-testid={`${kind}-photo-${source}`}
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
            alt={
              invoice
                ? pl
                  ? "Faktura"
                  : "Invoice"
                : pl
                  ? "Zdjęcie przepisu"
                  : "Recipe photo"
            }
          />
        </details>
      )}
      {busy && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 text-sm"
        >
          {photo
            ? pl
              ? "AI odczytuje pozycje…"
              : "AI is reading items…"
            : pl
              ? "Przygotowuję zdjęcie…"
              : "Preparing photo…"}
          {photo && (
            <Button variant="outline" onClick={() => request.current?.abort()}>
              {pl ? "Zatrzymaj" : "Stop"}
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {!draft && (
        <Button
          className="w-full"
          type="button"
          disabled={!photo || busy}
          onClick={read}
        >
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
          "lines" in draft ? (
            <InvoiceReview {...props} draft={draft} catalog={catalog.data} />
          ) : (
            <PhotoReview {...props} draft={draft} catalog={catalog.data} />
          )
        ) : (
          <Button variant="outline" onClick={() => catalog.refetch()}>
            {pl ? "Wczytaj bazę składników" : "Load ingredient catalog"}
          </Button>
        ))}
    </>
  );
}
