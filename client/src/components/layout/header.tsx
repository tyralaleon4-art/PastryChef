import {Announcement} from "../announcement";
import { SubscriptionNotice } from "../subscription";
import { LogOut } from "lucide-react";
import { useI18n } from "@/i18n";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import MobileNav from "./mobile-nav";

interface HeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export default function Header({ title, subtitle, action }: HeaderProps) {
  const { user, logout } = useAuth();
  const { t } = useI18n();

  const initials = user?.displayName
    ? user.displayName.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)
    : user?.username?.slice(0, 2).toUpperCase() || "?";

  const displayName = user?.displayName || user?.username || "";

  return (
    <header className="bg-card border-b border-border/80 flex-shrink-0" data-testid="page-header">
      <div className="px-4 md:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center max-sm:flex-1">
          <MobileNav />
          <div className="ml-3 md:ml-0">
            <h2
              className="text-xl md:text-2xl font-bold text-foreground tracking-tight leading-tight"
              data-testid="page-title"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs md:text-sm text-muted-foreground mt-0.5" data-testid="page-subtitle">{subtitle}</p>
            )}
          </div>
        </div>
        <Button className="sm:hidden size-11 shrink-0 text-secondary" variant="ghost" size="icon"
          aria-label={t("auth.logout")} onClick={logout}><LogOut /></Button>
        <div className={`items-center gap-3 sm:ml-auto ${action ? "flex max-sm:w-full" : "hidden sm:flex"}`}>
          {action}
          <div className="hidden sm:flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold bg-primary text-primary-foreground flex-shrink-0"
              data-testid="user-avatar"
            >
              {initials}
            </div>
            <span className="text-sm font-medium text-foreground/80" data-testid="user-name">{displayName}</span>
          </div>
        </div>
      </div>
      <SubscriptionNotice />
      {!user?.isDemo&&<Announcement/>}
    </header>
  );
}
