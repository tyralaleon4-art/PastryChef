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

        <Card className="shadow-sm">
          <CardHeader className="items-center text-center space-y-0 px-6 pt-10 pb-7 sm:px-10">
            <img
              src="/logo-pastry-pro-dark.png"
              alt=""
              className="h-24 w-24 rounded-2xl object-cover"
            />
            <h1 className="pt-5 text-2xl font-bold text-foreground">{BRANDING.productName}</h1>
            <p className="text-sm text-muted-foreground">by {BRANDING.creatorName}</p>
            <CardDescription className="pt-4">{t("login.continue")}</CardDescription>
          </CardHeader>
          <CardContent className="px-6 pb-10 sm:px-10">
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
                className="w-full h-12 text-base font-semibold mt-2"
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
