import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Download, MoreVertical, PlusSquare, Share, Smartphone } from 'lucide-react';
import { useI18n } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function standalone() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// Listen once at startup: the browser may offer installation before any page or menu loads.
function useInstallApp() {
  const [installed, setInstalled] = useState(standalone);
  const [offer, setOffer] = useState<InstallPrompt | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const mode = window.matchMedia('(display-mode: standalone)');
    function finish() {
      setInstalled(true);
      setOffer(null);
    }
    function checkMode() {
      if (standalone()) finish();
    }
    function capture(event: Event) {
      if (standalone()) return;
      event.preventDefault();
      setFailed(false);
      setOffer(event as InstallPrompt);
    }
    mode.addEventListener?.('change', checkMode);
    window.addEventListener('appinstalled', finish);
    window.addEventListener('beforeinstallprompt', capture);
    return () => {
      mode.removeEventListener?.('change', checkMode);
      window.removeEventListener('appinstalled', finish);
      window.removeEventListener('beforeinstallprompt', capture);
    };
  }, []);

  async function install() {
    if (!offer || busy) return;
    setBusy(true);
    try {
      await offer.prompt();
      if ((await offer.userChoice).outcome === 'accepted') setInstalled(true);
    } catch {
      setFailed(true);
    } finally {
      // A deferred event can only be used once, even when dismissed.
      setOffer(current => current === offer ? null : current);
      setBusy(false);
    }
  }
  return { installed, canPrompt: !!offer, install, busy, failed };
}

const InstallContext = createContext<ReturnType<typeof useInstallApp> | null>(null);
export function InstallProvider({ children }: { children: ReactNode }) {
  const state = useInstallApp();
  return <InstallContext.Provider value={state}>{children}</InstallContext.Provider>;
}

function Instructions({ pl }: { pl: boolean }) {
  const android = /Android/i.test(navigator.userAgent);
  const steps = {
    ios: [
      [Smartphone, pl ? <>Otwórz stronę w <strong>Safari</strong>.</> : <>Open this page in <strong>Safari</strong>.</>],
      [Share, pl ? <>Kliknij ikonę <strong>Udostępnij</strong> na dole ekranu.</> : <>Tap <strong>Share</strong> at the bottom of the screen.</>],
      [PlusSquare, pl ? <>Wybierz <strong>Do ekranu początkowego</strong> i kliknij <strong>Dodaj</strong>.</> : <>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</>],
    ],
    android: [
      [Smartphone, pl ? <>Otwórz stronę w <strong>Chrome</strong>.</> : <>Open this page in <strong>Chrome</strong>.</>],
      [MoreVertical, pl ? <>Kliknij <strong>trzy kropki (⋮)</strong> w prawym górnym rogu.</> : <>Tap the <strong>three dots (⋮)</strong> in the top right corner.</>],
      [PlusSquare, pl ? <>Wybierz <strong>Zainstaluj aplikację</strong> lub <strong>Dodaj do ekranu głównego</strong>.</> : <>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</>],
    ],
  } as const;
  return <Tabs defaultValue={android ? 'android' : 'ios'}>
    <TabsList className="grid grid-cols-2 bg-[#E6DDD2]" aria-label={pl ? 'System telefonu' : 'Phone operating system'}>
      <TabsTrigger value="ios" className="px-1 text-xs sm:text-sm">iPhone (Safari)</TabsTrigger>
      <TabsTrigger value="android" className="px-1 text-xs sm:text-sm">Android (Chrome)</TabsTrigger>
    </TabsList>
    {(['ios', 'android'] as const).map(os => <TabsContent key={os} value={os}>
      <ol className="divide-y divide-border">
        {steps[os].map(([Icon, text], index) => <li key={index} className="flex items-center gap-3 py-4 last:pb-1 text-sm leading-relaxed">
          <span className="font-mono text-secondary">{index + 1}.</span>
          <Icon aria-hidden="true" className="shrink-0 text-[#A47551]" size={21} />
          <span>{text}</span>
        </li>)}
      </ol>
    </TabsContent>)}
  </Tabs>;
}

const styles = {
  landing: 'text-secondary hover:text-primary hover:underline px-2',
  settings: 'w-full justify-start rounded-xl border bg-card px-5 py-4 hover:bg-muted',
  menu: 'w-full justify-start rounded-lg px-2 text-sidebar-foreground/90 hover:bg-sidebar-accent',
};

export function InstallAppDialog({ placement }: { placement: keyof typeof styles }) {
  const state = useContext(InstallContext);
  const pl = useI18n().language === 'pl';
  if (!state || state.installed) return null;
  const { canPrompt, busy, failed, install } = state;
  const ua = navigator.userAgent;
  const embedded = /Instagram/i.test(ua) ? 'Instagram' : /FBAN|FBAV/i.test(ua) ? 'Facebook' : null;
  const title = pl ? 'Dodaj na ekran telefonu' : 'Add to your home screen';
  return <Dialog>
    <DialogTrigger className={`inline-flex min-h-11 gap-2 items-center text-sm font-medium ${styles[placement]}`}>
      <Smartphone size={18} aria-hidden="true" className="shrink-0" />
      {placement === 'landing' ? (pl ? 'Zainstaluj jako aplikację na telefon' : 'Install as an app on your phone') : title}
    </DialogTrigger>
    <DialogContent className="w-[94vw] max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
      <DialogTitle className="pr-6 font-heading text-xl">{title}</DialogTitle>
      {embedded && <div role="note" className="rounded-xl border-2 border-[#A47551] bg-[#A47551]/10 p-3 text-sm leading-relaxed">
        {pl ? <>Otworzyłeś stronę wewnątrz {embedded === 'Instagram' ? 'Instagrama' : 'Facebooka'}. Aby dodać Pastry Pro jako aplikację, kliknij trzy kropki (⋯) w prawym górnym rogu i wybierz <strong>Otwórz w przeglądarce</strong> (Safari lub Chrome).</>
          : <>You opened this page inside {embedded}. Tap the three dots (⋯) in the top right corner and choose <strong>Open in external browser</strong> (Safari or Chrome) to install.</>}
      </div>}
      <DialogDescription>{pl ? 'Otwieraj Pastry Pro jednym dotknięciem, prosto z ekranu telefonu.' : 'Open Pastry Pro with one tap from your home screen.'}</DialogDescription>
      {failed && <p role="alert" className="text-sm text-destructive">{pl ? 'Nie udało się uruchomić instalacji. Skorzystaj z instrukcji poniżej.' : 'Could not start installation. Follow the steps below.'}</p>}
      {canPrompt ? <>
        <Button className="h-12" onClick={install} disabled={busy}><Download />{pl ? 'Zainstaluj teraz' : 'Install now'}</Button>
        <details className="group">
          <summary className="flex items-center justify-between py-2 cursor-pointer text-sm font-semibold">{pl ? 'Instrukcja ręczna' : 'Manual installation'}<ChevronDown size={18} className="group-open:rotate-180" /></summary>
          <Instructions pl={pl} />
        </details>
      </> : <Instructions pl={pl} />}
    </DialogContent>
  </Dialog>;
}
