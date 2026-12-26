import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { studioSchema, type Studio } from "@shared/studio";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/i18n";
import { useToast } from "@/hooks/use-toast";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Input } from "./ui/input";
export function useStudio(enabled = true) {
  const { user } = useAuth();
  return useQuery<Studio>({
    queryKey: ["/api/studio", user?.id],
    enabled: enabled && !!user && !user.isDemo,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/studio", {
        signal,
        cache: "no-store",
        headers: { "X-Studio-Owner": user!.id },
      });
      if (!response.ok) throw Error("Unavailable");
      return studioSchema.parse(await response.json());
    },
    staleTime: 60000,
    retry: 1,
  });
}
export function StudioCard() {
  const { data, isError, refetch } = useStudio();
  const pl = useI18n().language === "pl";
  return (
    <Card className="p-4 sm:p-6 space-y-4">
      <h2 className="font-semibold text-lg">
        {pl ? "Moja pracownia" : "My studio"}
      </h2>
      {isError ? (
        <Button variant="outline" onClick={() => refetch()}>
          {pl ? "Błąd wczytywania. Ponów" : "Load failed. Retry"}
        </Button>
      ) : data ? (
        <StudioForm initial={data} />
      ) : (
        "…"
      )}
    </Card>
  );
}
export function StudioForm({
  initial,
  onSaved,
}: {
  initial: Studio;
  onSaved?: (s: Studio) => void;
}) {
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  const client = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState(initial.name),
    [rate, setRate] = useState(String(initial.hourlyRate)),
    [margin, setMargin] = useState(String(initial.margin ?? "")),
    [logo, setLogo] = useState(initial.logo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const value = studioSchema.safeParse({
    name,
    hourlyRate: Number(rate),
    margin: margin === "" ? null : Number(margin),
    logo,
  });
  const save = useMutation({
    mutationFn: async (v: Studio) => {
      const res = await fetch("/api/studio", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Studio-Owner": user!.id,
        },
        body: JSON.stringify(v),
      });
      if (!res.ok) throw Error("Studio not saved");
      return studioSchema.parse(await res.json());
    },
    onSuccess: async (saved) => {
      const queryKey = ["/api/studio", user!.id];
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, saved);
      setLogo(saved.logo);
      setName(saved.name);
      toast({
        title: pl ? "Zapisano ustawienia pracowni" : "Studio settings saved",
      });
      onSaved?.(saved);
    },
    onError: () =>
      setError(
        pl
          ? "Nie zapisano ustawień. Spróbuj ponownie."
          : "Settings not saved. Please retry.",
      ),
  });
  async function preview(file: File) {
    setBusy(true);
    setError("");
    try {
      if (
        file.size > 3 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "image/webp"].includes(file.type)
      )
        throw Error();
      const response = await fetch("/api/studio/preview", {
        method: "POST",
        body: file,
      });
      if (!response.ok) throw Error();
      setLogo((await response.json()).logo);
    } catch {
      setError(
        pl
          ? "Nie udało się wczytać logo. Wybierz mniejszy JPG, PNG lub WebP."
          : "Could not load logo. Choose a smaller JPG, PNG or WebP.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && !save.isPending && value.success) {
          setError("");
          save.mutate(value.data);
        }
      }}
    >
      <fieldset
        className="space-y-4 min-w-0 text-sm font-medium"
        disabled={busy || save.isPending}
      >
        <label className="block">
          {pl ? "Nazwa pracowni" : "Studio name"}
          <Input
            className="mt-1 text-base"
            maxLength={90}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-3">
          {logo && (
            <img
              className="rounded bg-white object-contain w-28 h-16"
              alt="Logo"
              src={logo}
            />
          )}
          <label className="relative overflow-hidden border rounded-lg px-3 py-3 bg-card focus-within:ring-2">
            {busy
              ? "…"
              : logo
                ? pl
                  ? "Zmień logo"
                  : "Replace logo"
                : pl
                  ? "Dodaj logo"
                  : "Add logo"}
            <input
              aria-label="Logo"
              type="file"
              className="absolute inset-0 w-full h-full cursor-pointer opacity-0"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) preview(file);
              }}
            />
          </label>
          {logo && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive"
              onClick={() => {
                setLogo(null);
                setError("");
              }}
            >
              {pl ? "Usuń logo" : "Remove logo"}
            </Button>
          )}
          <p className="w-full text-xs font-normal text-muted-foreground">
            JPG, PNG, WebP · 3 MB · 16 MP.{" "}
            {pl
              ? "Nazwa i logo pojawią się na kartach receptur i planach produkcji po zapisaniu."
              : "After saving, your name and logo will appear on recipe sheets and production plans."}
          </p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label>
            {pl ? "Stawka godzinowa (PLN)" : "Hourly rate (PLN)"}
            <Input
              className="mt-1 text-base"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="99999.99"
              required
              value={rate}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
          <label>
            {pl ? "Domyślna marża (%)" : "Default margin (%)"}
            <Input
              className="mt-1 text-base"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="99.99"
              value={margin}
              onChange={(e) => setMargin(e.target.value)}
            />
          </label>
        </div>
        <p className="text-xs font-normal text-muted-foreground">
          {pl
            ? "Marża to zysk podzielony przez cenę netto. Puste pole zachowa dotychczasową metodę wyceny. Zapis nie zmienia receptur."
            : "Margin is profit divided by net price. Leave blank for the original pricing method. Saving does not change recipes."}
        </p>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Button
          type="submit"
          className="min-h-11 scroll-mb-24 md:scroll-mb-0"
          disabled={!value.success}
        >
          {save.isPending ? "…" : pl ? "Zapisz pracownię" : "Save studio"}
        </Button>
      </fieldset>
    </form>
  );
}
