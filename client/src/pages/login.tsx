import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/i18n";
import { BRANDING } from "@/config/branding";

export default function Login() {
  const { login, register } = useAuth();
  const [location, setLocation] = useLocation();
  const signup = location === "/register";
  const { toast } = useToast();
  const { t, language } = useI18n();
  const [isLoading, setIsLoading] = useState(false);

  const pl = language === "pl";
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      if (signup) await register(loginForm.username, loginForm.password, email);
      else await login(loginForm.username, loginForm.password);
      setLocation("/");
    } catch (err: any) {
      if (signup) {
        const message = String(err.message);
        if (message.includes("ACCOUNT_CREATED_LOGIN_REQUIRED")) {
          setLocation("/");
          toast({ title: pl ? "Konto utworzone. Zaloguj się." : "Account created. Please sign in." });
        } else if (message.startsWith("409:")) {
          setError(pl ? "Nazwa użytkownika lub e-mail są już zajęte." : "Username or email already in use.");
        } else if (message.startsWith("429:")) {
          setError(pl ? "Za dużo prób. Spróbuj za 15 minut." : "Too many attempts. Try again in 15 minutes.");
        } else if (message.startsWith("400:")) {
          setError(pl ? "Sprawdź e-mail, nazwę bez spacji oraz hasło (min. 8 znaków, maks. 72 bajty)." : "Check your email, username without spaces and password (8 characters minimum, 72 bytes maximum).");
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
          <CardHeader className="items-center text-center space-y-0 px-6 pt-10 pb-7 sm:px-10">
            <h1>
              <img src="/pastry-pro-signature.png" alt={`${BRANDING.productName} by ${BRANDING.creatorName}`}
                className={signup ? "w-auto h-32 object-contain" : "w-auto h-48 object-contain"} />
            </h1>
            {signup && <h2 className="text-xl font-bold pt-4">{t("login.createAccount")}</h2>}
            <CardDescription className="pt-3">{signup ? (pl ? "Wypróbuj Pastry Pro bezpłatnie przez 30 dni." : "Try Pastry Pro free for 30 days.") : t("login.continue")}</CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-10 sm:px-10">
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-username" className="text-foreground/80 font-medium">{t("login.username")}</Label>
                <Input
                  id="login-username"
                  type="text"
                  placeholder={t(signup ? "login.chooseUsername" : "login.enterUsername")}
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
                <Label htmlFor="register-email">E-mail</Label>
                <Input id="register-email" type="email" autoComplete="email" required maxLength={254}
                  className="text-base" value={email} onChange={e => setEmail(e.target.value)} />
              </div>}
              <div className="space-y-1.5">
                <Label htmlFor="login-password" className="text-foreground/80 font-medium">{t("login.password")}</Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder={signup ? (pl ? "Minimum 8 znaków" : "At least 8 characters") : t("login.enterPassword")}
                  minLength={signup ? 8 : undefined}
                  style={{ fontSize: '16px' }}
                  value={loginForm.password}
                  onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))}
                  required
                  autoComplete={signup ? "new-password" : "current-password"}
                />
              </div>
              {signup && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <Button
                type="submit"
                className="w-full h-12 text-base font-semibold mt-2"
                disabled={isLoading}
              >
                {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t(signup ? "login.creatingAccount" : "login.loggingIn")}</> : t(signup ? "login.createAccount" : "login.signIn")}
              </Button>
            </form>
            <p className="text-center text-sm mt-5 text-muted-foreground">
              {signup ? (pl ? "Masz już konto?" : "Already registered?") : (pl ? "Nie masz konta?" : "New to Pastry Pro?")} {" "}
              <button type="button" disabled={isLoading} className="font-semibold text-primary underline underline-offset-4" onClick={() => {
                setError("");
                setLoginForm({ username: "", password: "" });
                setEmail("");
                setLocation(signup ? "/" : "/register");
              }}>{signup ? t("login.signIn") : (pl ? "Załóż konto" : "Sign up")}</button>
            </p>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6 tracking-wide">
          © 2026 {BRANDING.productName} · {t("login.footer")}
        </p>
      </div>
    </div>
  );
}
