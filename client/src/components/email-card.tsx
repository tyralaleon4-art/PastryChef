import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/i18n";
import { useToast } from "@/hooks/use-toast";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { PasswordInput } from "./password-input";
import { ResendVerification } from "./resend-verification";

export function EmailCard({ current, confirmed }: { current: string | null; confirmed: boolean }) {
  const pl = useI18n().language === "pl";
  const { toast } = useToast();
  const client = useQueryClient();
  const [email, setEmail] = useState(current ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, currentPassword: password }),
      });
      if (!res.ok) {
        const { code } = await res.json().catch(() => ({ code: "" }));
        return void toast({
          variant: "destructive",
          title: code === "WRONG_PASSWORD"
            ? pl ? "Nieprawidłowe hasło" : "Wrong password"
            : code === "EMAIL_TAKEN"
              ? pl ? "Ten e-mail jest już używany" : "Email already in use"
              : pl ? "Nie udało się zapisać" : "Could not save",
        });
      }
      setPassword("");
      await client.invalidateQueries({ queryKey: ["/api/auth/me"] });
      toast({ title: pl ? "E-mail zapisany" : "Email saved", description: pl ? "Potwierdź go linkiem ze skrzynki." : "Confirm it with the link we sent." });
    } catch {
      toast({ variant: "destructive", title: pl ? "Brak połączenia" : "No connection" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4 sm:p-6 space-y-3">
      <form onSubmit={save} className="space-y-3">
        <h2 className="font-semibold text-lg">{pl ? "E-mail konta" : "Account email"}</h2>
        <p className="text-sm text-muted-foreground">{pl ? "Na ten adres wyślemy link do hasła i przypomnienia o dostępie." : "We send password links and access reminders here."}</p>
        <label className="block text-sm">E-mail
          <Input className="text-base" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm">{pl ? "Aktualne hasło" : "Current password"}
          <PasswordInput className="text-base" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <Button type="submit" className="min-h-11" disabled={busy}>{busy ? "…" : pl ? "Zapisz e-mail" : "Save email"}</Button>
      </form>
      {current && (confirmed
        ? <p className="text-sm text-[hsl(var(--success))]">{pl ? "Adres potwierdzony" : "Address confirmed"}</p>
        : <><p className="text-sm">{pl ? "Adres czeka na potwierdzenie." : "Address not confirmed yet."}</p><ResendVerification /></>)}
    </Card>
  );
}
