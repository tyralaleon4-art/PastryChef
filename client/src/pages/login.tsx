import { PasswordInput } from "@/components/password-input";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLocation, useSearch } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Check, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n";
import { legalReady, termsVersion } from "@shared/legal";
import { LegalLinks } from "@/components/legal-links";
import { BRANDING } from "@/config/branding";

export default function Login() {
  const { login, register, startDemo } = useAuth();
  const [location, setLocation] = useLocation();
  const search = useSearch();
  const signup = location === "/register" || new URLSearchParams(search).get("mode") === "register";
  const mode = signup ? "register" : "login";
  const [displayName, setDisplayName] = useState("");
  const { toast } = useToast();
  const { t, language } = useI18n();
  const [isLoading, setIsLoading] = useState(false);

  const pl = language === "pl";
  const [email, setEmail] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });

  const [confirmation, setConfirmation] = useState("");
  const mismatch = confirmation !== "" && confirmation !== loginForm.password;
  const confirmed = loginForm.password.length >= 6 && confirmation === loginForm.password;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (signup && !confirmed) return;
    setError("");
    setIsLoading(true);
    try {
      if (signup) await register(loginForm.username, loginForm.password, email.trim(), displayName.trim(), accepted ? termsVersion : undefined);
      else await login(loginForm.username, loginForm.password);
      setLocation("/");
    } catch (err: any) {
      if (signup) {
        const message = String(err.message);
        if (message.includes("ACCOUNT_CREATED_LOGIN_REQUIRED")) {
          setLocation("/login");
          toast({ title: pl ? "Konto utworzone. Zaloguj się." : "Account created. Please sign in." });
        } else if (message.startsWith("409:")) {
          setError(message.includes("EMAIL_TAKEN")
            ? (pl ? "Ten adres e-mail jest już używany." : "Email already in use.") : t("login.usernameTaken"));
        } else if (message.startsWith("429:")) {
          setError(pl ? "Za dużo prób. Spróbuj za 15 minut." : "Too many attempts. Try again in 15 minutes.");
        } else if (message.startsWith("400:")) {
          setError(pl ? "Sprawdź e-mail, login (min. 3 znaki bez spacji) oraz hasło (min. 6 znaków, maks. 72 bajty)." : "Check your email, username (3 or more characters without spaces) and password (6 characters minimum, 72 bytes maximum).");
        } else setError(t("login.registrationFailed"));
        return;
      }
      let msg = t("login.loginError");
      if (err.message?.includes("401")) {
        msg = t("login.invalidCredentials");
      } else if (err.message?.includes("429")) {
        msg = language === "en"
          ? "Too many login attempts. Please try again in a few minutes."
          : "Zbyt wiele prób logowania. Spróbuj ponownie za kilka minut.";
      }
      toast({ title: t("login.loginFailed"), description: msg, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center login-bg p-4">
      <div className="w-full max-w-md">

        <Card className="shadow-sm">
          <CardHeader className="items-center pt-6 pb-5">
            <h1>
              <img src="/pastry-pro-signature.png" alt={`${BRANDING.productName} by ${BRANDING.creatorName}`}
                className="w-auto h-32 object-contain" />
            </h1>
          </CardHeader>
          <CardContent className="px-6 pb-7 sm:px-10">
            <Tabs value={mode} onValueChange={value => {
              setError("");
              setLoginForm({ username: "", password: "" });
              setConfirmation("");
              setEmail("");
              setAccepted(false);
              setDisplayName("");
              setLocation(value === "register" ? "/login?mode=register" : "/login");
            }}>
              <TabsList className="grid grid-cols-2 h-11" aria-label={pl ? "Dostęp do konta" : "Account access"}>
                <TabsTrigger value="login" disabled={isLoading}>{t("login.signIn")}</TabsTrigger>
                <TabsTrigger value="register" disabled={isLoading}>{pl ? "Załóż konto" : "Sign up"}</TabsTrigger>
              </TabsList>
              <TabsContent key={mode} value={mode}>
                <CardDescription className="text-center pt-2 pb-5">
                  {signup ? (pl ? "30 dni za darmo, bez podawania karty" : "30 days free, no card required") : t("login.continue")}
                </CardDescription>
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-username" className="text-foreground/80 font-medium">{t("login.username")}</Label>
                    <Input
                      id="login-username"
                      type="text"
                      placeholder={t(signup ? "login.chooseUsername" : "login.enterUsername")}
                      minLength={signup ? 3 : undefined}
                      maxLength={signup ? 64 : undefined}
                      pattern={signup ? "\\S+" : undefined}
                      style={{ fontSize: '16px' }}
                      value={loginForm.username}
                      onChange={e => setLoginForm(f => ({ ...f, username: e.target.value.trim() }))}
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                    />
                  </div>
                  {signup && <div className="space-y-1.5">
                    <Label htmlFor="register-name">{pl ? "Nazwa pracowni lub imię" : "Studio or first name"} <span className="font-normal text-muted-foreground">({t("login.optional")})</span></Label>
                    <Input id="register-name" autoComplete="organization" maxLength={120} value={displayName}
                      style={{ fontSize: '16px' }} onChange={e => setDisplayName(e.target.value)} />
                  </div>}
                  {signup && <div className="space-y-1.5">
                    <Label htmlFor="register-email">E-mail</Label>
                    <Input id="register-email" type="email" autoComplete="email" maxLength={254} required
                      className="text-base" value={email} onChange={e => setEmail(e.target.value)} />
                    <p className="text-xs text-muted-foreground">{pl ? "Wyślemy link potwierdzający. Dzięki niemu odzyskasz hasło." : "We will send a confirmation link. It lets you recover your password."}</p>
                  </div>}
                  <div className="space-y-1.5">
                    <Label htmlFor="login-password" className="text-foreground/80 font-medium">{t("login.password")}</Label>
                    <PasswordInput
                      id="login-password"
                      placeholder={signup ? t("login.minPassword") : t("login.enterPassword")}
                      minLength={signup ? 6 : undefined}
                      style={{ fontSize: '16px' }}
                      value={loginForm.password}
                      onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))}
                      required
                      autoComplete={signup ? "new-password" : "current-password"}
                    />
                  </div>
                  {signup && <div className="space-y-1.5">
                    <Label htmlFor="confirm-password">{pl ? "Powtórz hasło" : "Confirm password"}</Label>
                    <PasswordInput id="confirm-password" autoComplete="new-password" required minLength={6}
                      placeholder={pl ? "Wpisz hasło ponownie" : "Enter your password again"}
                      value={confirmation} onChange={e => setConfirmation(e.target.value)}
                      aria-invalid={mismatch} aria-describedby="password-feedback" />
                    <div id="password-feedback" aria-live="polite" className="text-sm">
                      {mismatch && <p className="text-destructive">{pl ? "Hasła nie są takie same" : "Passwords do not match"}</p>}
                      {confirmed && <p className="flex items-center gap-1 text-[hsl(var(--success))]"><Check size={16} />{pl ? "Hasła są zgodne" : "Passwords match"}</p>}
                    </div>
                  </div>}
                  {signup && legalReady() && <label className="flex items-start gap-3 text-sm py-1">
                    <input type="checkbox" required className="mt-0.5 size-5 shrink-0 accent-[#2b1b17]" checked={accepted} onChange={e => setAccepted(e.target.checked)} />
                    <span>{pl ? "Akceptuję " : "I accept the "}<a className="underline" target="_blank" href={`/regulamin?lang=${pl ? "pl" : "en"}`}>{pl ? "regulamin" : "terms of service"}</a>.{" "}
                      {pl ? "Zasady przetwarzania danych opisuje " : "Data processing is described in the "}<a className="underline" target="_blank" href={`/prywatnosc?lang=${pl ? "pl" : "en"}`}>{pl ? "polityka prywatności" : "privacy policy"}</a>.</span>
                  </label>}
                  {!signup && <p className="text-right"><a className="inline-block py-2 text-sm underline" href={`/reset-password?lang=${pl ? "pl" : "en"}`}>{pl ? "Nie pamiętam hasła" : "Forgot password?"}</a></p>}
                  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  <Button
                    type="submit"
                    className="w-full h-12 text-base font-semibold mt-2"
                    disabled={isLoading || (signup && !confirmed)}
                  >
                    {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t(signup ? "login.creatingAccount" : "login.loggingIn")}</> : t(signup ? "login.createAccount" : "login.signIn")}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
            {!signup && <Button variant="outline" className="w-full mt-3 h-11" disabled={isLoading}
              onClick={async () => {
                setIsLoading(true);
                try {
                  await startDemo(language);
                  setLocation("/");
                } catch (error) {
                  setError(String(error).includes("429:")
                    ? (pl ? "Zbyt wiele prób. Spróbuj za minutę." : "Too many attempts. Try again in a minute.")
                    : (pl ? "Nie udało się otworzyć demo. Spróbuj ponownie." : "Could not open the demo. Please retry."));
                } finally { setIsLoading(false); }
              }}>
              {pl ? "Wypróbuj wersję Demo" : "Try the demo"}
            </Button>}
          <LegalLinks pl={pl} className="mt-3" />
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6 tracking-wide">
          © 2026 {BRANDING.productName} · {t("login.footer")}
        </p>
      </div>
    </div>
  );
}
