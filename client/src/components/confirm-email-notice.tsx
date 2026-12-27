import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useI18n } from "@/i18n";
import { emailConfirmed } from "@shared/email";
import { Card } from "./ui/card";
import { ResendVerification } from "./resend-verification";

export function ConfirmEmailNotice() {
  const { user } = useAuth();
  const pl = useI18n().language === "pl";
  if (!user || user.isDemo || emailConfirmed(user)) return null;
  return (
    <Card className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3" data-testid="confirm-email-notice">
      <div className="min-w-0">
        <p className="font-semibold">
          {user.email ? (pl ? "Potwierdź swój e-mail" : "Confirm your email") : (pl ? "Dodaj e-mail do konta" : "Add an account email")}
        </p>
        <p className="text-sm text-muted-foreground break-words">
          {user.email
            ? pl ? `Link czeka w skrzynce ${user.email}.` : `The link is waiting at ${user.email}.`
            : pl ? "Bez niego nie odzyskasz hasła samodzielnie." : "Without it you cannot reset your password."}
        </p>
      </div>
      {user.email ? <ResendVerification /> : (
        <Link href="/settings" className="underline text-sm py-2">{pl ? "Przejdź do ustawień" : "Open settings"}</Link>
      )}
    </Card>
  );
}
