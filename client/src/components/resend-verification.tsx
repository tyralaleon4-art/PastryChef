import { useState } from "react";
import { useI18n } from "@/i18n";
import { Button } from "./ui/button";

export function ResendVerification() {
  const pl = useI18n().language === "pl";
  const [status, setStatus] = useState<number>();
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      setStatus((await fetch("/api/auth/resend-verification", { method: "POST" })).status);
    } catch {
      setStatus(0);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-1">
      <Button type="button" variant="outline" className="min-h-11" disabled={busy || status === 204} onClick={send}>
        {pl ? "Wyślij link ponownie" : "Send the link again"}
      </Button>
      {status !== undefined && (
        <p role="status" className="text-sm">
          {status === 204
            ? pl ? "Wysłane. Sprawdź skrzynkę i spam." : "Sent. Check your inbox and spam."
            : status === 429
              ? pl ? "Za dużo prób. Spróbuj za 15 minut." : "Too many attempts. Try again in 15 minutes."
              : pl ? "Nie udało się wysłać. Spróbuj później." : "Could not send. Try later."}
        </p>
      )}
    </div>
  );
}
