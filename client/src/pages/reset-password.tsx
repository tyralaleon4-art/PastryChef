import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// Standalone (no providers): the link must work signed in or signed out.
export default function ResetPassword() {
  const [token] = useState(() => window.location.hash.slice(1));
  const lang = new URLSearchParams(window.location.search).get("lang") || navigator.language;
  const pl = !lang.startsWith("en");
  const [value, setValue] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [show, setShow] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (token && value !== repeat)
      return setError(pl ? "Hasła nie są takie same." : "Passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/auth/${token ? "reset" : "forgot"}-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(token ? { token, password: value } : { email: value, language: pl ? "pl" : "en" }),
      });
      if (res.ok) return setDone(true);
      setError(
        res.status === 410
          ? pl ? "Link wygasł lub został już użyty. Poproś o nowy." : "This link expired or was already used. Request a new one."
          : res.status === 429
            ? pl ? "Za dużo prób. Spróbuj za 15 minut." : "Too many attempts. Try again in 15 minutes."
            : res.status === 503
              ? pl ? "Wysyłka jest chwilowo niedostępna. Napisz na kontakt@pastrypro.pl." : "Email is unavailable. Write to kontakt@pastrypro.pl."
              : pl ? "Sprawdź dane i spróbuj ponownie." : "Check your details and try again.",
      );
    } catch {
      setError(pl ? "Brak połączenia. Spróbuj ponownie." : "No connection. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen login-bg grid place-items-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4 p-6">
          <img src="/pastry-pro-signature.png" alt="Pastry Pro" className="mx-auto h-28 w-auto object-contain" />
          <h1 className="text-xl font-bold">
            {token ? (pl ? "Ustaw nowe hasło" : "Set a new password") : (pl ? "Odzyskaj hasło" : "Recover your password")}
          </h1>
          {done ? (
            <p role="status">
              {token
                ? pl ? "Hasło zmienione. Zaloguj się nowym hasłem." : "Password changed. Sign in with it."
                : pl ? "Jeśli ten adres jest przypisany do konta, wyślemy link. Sprawdź też spam." : "If an account uses this address, we will send a link. Check spam too."}
            </p>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {token ? (
                <>
                  <label className="block text-sm">{pl ? "Nowe hasło (min. 6 znaków)" : "New password (6+ characters)"}
                    <Input type={show ? "text" : "password"} className="text-base" autoComplete="new-password" required minLength={6} value={value} onChange={(e) => setValue(e.target.value)} />
                  </label>
                  <label className="block text-sm">{pl ? "Powtórz hasło" : "Confirm password"}
                    <Input type={show ? "text" : "password"} className="text-base" autoComplete="new-password" required minLength={6} value={repeat} onChange={(e) => setRepeat(e.target.value)} />
                  </label>
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {pl ? "Pokaż hasło" : "Show password"}
                  </label>
                </>
              ) : (
                <label className="block text-sm">{pl ? "E-mail konta" : "Account email"}
                  <Input className="text-base" type="email" autoComplete="email" required maxLength={254} value={value} onChange={(e) => setValue(e.target.value)} />
                </label>
              )}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button className="w-full h-11" disabled={busy}>
                {busy ? "…" : token ? (pl ? "Zapisz hasło" : "Save password") : (pl ? "Wyślij link" : "Send link")}
              </Button>
              {token && <a className="block text-center text-sm underline" href={`/reset-password?lang=${pl ? "pl" : "en"}`}>{pl ? "Poproś o nowy link" : "Request a new link"}</a>}
            </form>
          )}
          <a className="block text-center text-sm underline py-2" href="/login">{pl ? "Wróć do logowania" : "Back to sign in"}</a>
        </CardContent>
      </Card>
    </main>
  );
}
