import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/i18n";
import { BRANDING } from "@/config/branding";

export default function Login() {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { t, language } = useI18n();
  const [isLoading, setIsLoading] = useState(false);

  const [loginForm, setLoginForm] = useState({ username: "", password: "" });

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    try {
      await login(loginForm.username, loginForm.password);
      setLocation("/");
    } catch (err: any) {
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

        {/* Brand Header */}
        <div className="text-center mb-8">
          <img
            src="/logo-art-de-sucre.png"
            alt="Art de Sucre by Leon Tyrała"
            className="mx-auto h-40 w-40 rounded-2xl object-cover shadow-sm"
          />
          <p className="text-secondary text-xs tracking-[0.3em] uppercase font-medium mt-4">{BRANDING.productName}</p>
          <p className="text-muted-foreground text-sm mt-4 leading-relaxed">
            {t("login.tagline")}
          </p>
        </div>

        <Card className="border border-border/80 shadow-lg bg-white">
          <div className="h-1 rounded-t-lg bg-gradient-to-r from-secondary/80 via-secondary to-secondary/60" />
          <CardHeader className="pb-4">
            <CardTitle className="text-xl text-foreground">{t("login.welcome")}</CardTitle>
            <CardDescription>{t("login.continue")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-username" className="text-foreground/80 font-medium">{t("login.username")}</Label>
                <Input
                  id="login-username"
                  type="text"
                  placeholder={t("login.enterUsername")}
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
              <div className="space-y-1.5">
                <Label htmlFor="login-password" className="text-foreground/80 font-medium">{t("login.password")}</Label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder={t("login.enterPassword")}
                  style={{ fontSize: '16px' }}
                  value={loginForm.password}
                  onChange={e => setLoginForm(f => ({ ...f, password: e.target.value }))}
                  required
                  autoComplete="current-password"
                />
              </div>
              <Button
                type="submit"
                className="w-full h-12 text-base font-semibold mt-2 bg-primary hover:bg-primary/90 text-primary-foreground"
                disabled={isLoading}
              >
                {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t("login.loggingIn")}</> : t("login.signIn")}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6 tracking-wide">
          © 2026 {BRANDING.productName} · {t("login.footer")}
        </p>
      </div>
    </div>
  );
}
