import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useI18n } from '@/i18n';
import { Button } from '@/components/ui/button';

export function DemoBanner() {
  const { logout } = useAuth();
  const { language } = useI18n();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pl = language === 'pl';
  async function register() {
    setBusy(true);
    try {
      await logout();
      window.location.replace('/login?mode=register');
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return <aside className="bg-[#2B1B17] text-[#F7F3EE] border-b-2 border-[#A47551] flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-3 py-2 text-center text-xs sm:text-sm print:hidden">
    <span>{pl ? 'Oglądasz interaktywną wersję Demo (podgląd bez zapisywania zmian)' : 'You’re viewing the interactive Demo (changes cannot be saved)'}</span>
    <Button size="sm" disabled={busy} onClick={register} className="bg-[#f4d2ad] text-[#2B1B17] hover:bg-[#ffe6cb] font-semibold">
      {pl ? 'Załóż darmowe konto' : 'Create a free account'}
    </Button>
    {failed && <span role="alert">{pl ? 'Nie udało się wylogować. Spróbuj ponownie.' : 'Could not log out. Please try again.'}</span>}
  </aside>;
}
