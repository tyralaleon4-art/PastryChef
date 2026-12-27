import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

// Standalone like the reset page. A button, so mail scanners cannot confirm by opening the link.
export default function VerifyEmail() {
  const [token] = useState(() => window.location.hash.slice(1));
  const lang = new URLSearchParams(window.location.search).get("lang") || navigator.language;
  const pl = !lang.startsWith("en");
  const [status, setStatus] = useState<number>();
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      setStatus(res.status);
    } catch {
      setStatus(0);
    } finally {
      setBusy(false);
    }
  }
  const invalid = !token || status === 400 || status === 410;
  return (
    <main className="min-h-screen login-bg grid place-items-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4 p-6 text-center">
          <img src="/pastry-pro-signature.png" alt="Pastry Pro" className="mx-auto h-28 w-auto object-contain" />
          <h1 className="text-xl font-bold">{pl ? "Potwierdzenie adresu e-mail" : "Email confirmation"}</h1>
          {status === 204 ? (
            <p role="status">{pl ? "Adres potwierdzony. Możesz korzystać z aplikacji." : "Address confirmed. You can use the app."}</p>
          ) : invalid ? (
            <p role="alert">{pl ? "Link jest nieprawidłowy lub wygasł. Zaloguj się i wyślij nowy." : "This link is invalid or expired. Sign in and send a new one."}</p>
          ) : (
            <>
              <Button className="w-full h-11" disabled={busy} onClick={confirm}>{busy ? "…" : pl ? "Potwierdź e-mail" : "Confirm email"}</Button>
              {status !== undefined && <p role="alert" className="text-sm text-destructive">{pl ? "Nie udało się. Spróbuj ponownie." : "That did not work. Try again."}</p>}
            </>
          )}
          <a className="block text-sm underline py-2" href="/">{pl ? "Przejdź do aplikacji" : "Open the app"}</a>
        </CardContent>
      </Card>
    </main>
  );
}
