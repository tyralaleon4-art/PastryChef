import { InstallAppDialog } from "@/components/install-app-dialog";
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { ArrowRight, Calculator, Check, CirclePlay, FileText, Layers, Loader2, Play, Ruler, ShoppingBasket, Smartphone, Medal, Trophy } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useI18n } from '@/i18n';
import { useAuth } from '@/hooks/use-auth';

const signup = '/login?mode=register';
const width = 'mx-auto w-[90%] max-w-[1240px]';
const heading = 'text-center text-[30px] md:text-[40px] leading-tight font-bold tracking-[-0.045em]';

function Film({ pl }: { pl: boolean }) {
  return <Dialog>
    <DialogTrigger className="group relative block w-full aspect-[1.35] lg:aspect-[1.14] rounded-[24px] overflow-hidden bg-[#2B1B17] text-white focus-visible:ring-4 ring-accent">
      <img src="/pastry-cake.webp" alt="" className="absolute inset-0 size-full object-cover motion-safe:transition-transform duration-700 group-hover:scale-[1.035]" />
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-3.5 p-5 sm:p-8 pt-20 sm:pt-24 bg-gradient-to-t from-black/75 to-transparent text-left">
        <span className="grid place-items-center size-12 sm:size-14 bg-[#F7F3EE] rounded-full text-primary group-hover:bg-white"><Play size={20} className="ml-1" fill="currentColor" /></span>
        <span className="font-semibold text-sm sm:text-base">{pl ? 'Zobacz film' : 'Watch video'}<span className="block mt-0.5 font-mono text-xs text-white/80">00:10</span></span>
      </span>
    </DialogTrigger>
    <DialogContent className="max-w-4xl w-[94vw] bg-[#2B1B17] text-white border-none p-0 overflow-hidden rounded-xl" aria-describedby={undefined}>
      <DialogTitle className="sr-only">Pastry Pro — Food Cost</DialogTitle>
      <video src="/pastry-pro.mp4" controls playsInline autoPlay className="w-full aspect-video max-h-[86dvh]" aria-label="Pastry Pro — Food Cost" />
    </DialogContent>
  </Dialog>;
}

export default function Landing() {
  const { language, setGuestLanguage, t } = useI18n();
  const { startDemo } = useAuth();
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) root.style.scrollBehavior = 'smooth';
    const anchor = window.location.hash.slice(1);
    if (['about', 'features', 'steps'].includes(anchor)) document.getElementById(anchor)?.scrollIntoView({ behavior: 'instant' });
    return () => { root.style.scrollBehavior = previous; };
  }, []);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState<'limit' | 'failed' | null>(null);
  const pl = language === 'pl';
  const tr = (polish:string, english:string) => pl ? polish : english;
  const features = [
    [Layers, tr('Receptury i półprodukty','Recipes and components'),tr('Policz koszt biszkoptu, żelki i kremu raz. Używaj ich w każdym torcie.','Cost your sponge, jelly and cream once. Reuse them in every cake.')],
    [Ruler,tr('Przelicznik rantów i wag','Pan and weight converter'),tr('Zmień średnicę rantu lub wagę wypieku. Jednym kliknięciem przeliczysz cały przepis.','Change the pan diameter or target weight and scale the entire recipe in one click.')],
    [Calculator,tr('Food Cost i cena sprzedaży','Food cost and selling price'),tr('Uwzględnij koszt opakowania i marżę. Sprawdź cenę z VAT 8% lub 23%.','Include packaging and margin. Check the selling price with 8% or 23% VAT.')],
    [ShoppingBasket,tr('Plan produkcji i zakupy','Production and shopping'),tr('Zaplanuj wypieki i skopiuj zbiorczą listę zakupów do wiadomości na WhatsAppie.','Plan your bakes and copy a combined shopping list into WhatsApp.')],
    [FileText,tr('Karty PDF i alergeny','PDF sheets and allergens'),tr('Pobierz kartę technologiczną PDF. Wyślij klientowi link do składu i alergenów.','Download a PDF production sheet and send your customer a link to ingredients and allergens.')],
    [Smartphone,tr('Pracownia w telefonie','Your kitchen on your phone'),tr('Dodaj Pastry Pro do ekranu głównego. Aplikacja PWA działa na iOS i Androidzie.','Add Pastry Pro to your home screen. The web app works on iOS and Android.')],
  ] as const;
  const steps = pl ? ['Dodaj ceny swoich surowców','Zapisz receptury i półprodukty','Przeliczaj ranty, koszty i plany produkcji w sekundy']
    : ['Enter your ingredient prices','Save recipes and components','Scale pans, calculate costs and plan production in seconds'];
  const awards = [
    [Trophy, tr('Kulinarny Puchar Świata 2026 (Luksemburg)', 'Culinary World Cup 2026 (Luxembourg)'),
      tr('1. miejsce i 2 złote medale · Pastry Chef reprezentacji Polski', '1st place & 2 gold medals · Pastry Chef, Poland National Team')],
    [Medal, tr('Mistrz Polski w Przygotowaniu Deseru 2026', 'Polish Dessert Champion 2026'),
      tr('I miejsce · Expo Sweet', '1st place · Expo Sweet')],
    [Medal, tr('Akademia Mistrzów Smaku by Belvedere', 'Academy of Taste Masters by Belvedere'),
      tr('Najlepszy Cukiernik II edycji', 'Best Pastry Chef, 2nd Edition')],
  ] as const;
  const questions = [
    [tr('Czy moje receptury są widoczne dla innych użytkowników?', 'Can other users see my recipes?'),
      tr('Nie, wszystkie Twoje przepisy, półprodukty, kalkulacje i plany produkcji są w 100% prywatne i przypisane wyłącznie do Twojego konta. Inne pracownie ich nie widzą. Jeśli udostępnisz klientowi link, zobaczy on kartę ze składem i alergenami, a nie pełną recepturę.', 'No. Your recipes, components, calculations and production plans are private and tied exclusively to your account. Other pastry kitchens cannot see them. If you share a link with a customer, they see the ingredients and allergens, not the full recipe.')],
    [tr('Czy aplikacja działa na telefonie w pracowni?', 'Can I use the app on my phone in the kitchen?'),
      tr('Tak. Pastry Pro działa w przeglądarce na iPhonie i Androidzie. Możesz też dodać aplikację (PWA) do ekranu głównego i otwierać ją jednym dotknięciem.', 'Yes. Pastry Pro runs in your browser on iPhone and Android. Add the web app (PWA) to your home screen to open it with one tap.')],
    [tr('Czy muszę wpisywać wszystkie ceny składników od zera?', 'Do I have to enter every ingredient price from scratch?'),
      tr('Nie. Na start dostajesz własną bazę podstawowych składników. W kilka sekund dopasujesz ceny do oferty swojej hurtowni.', 'No. You start with your own catalog of common ingredients. Adjust prices to match your supplier’s rates in seconds.')],
    [tr('Czy mogę przeliczać torty z półproduktami i różnymi średnicami rantów?', 'Can I scale cakes with reusable components for different pan sizes?'),
      tr('Tak. Biszkopt, żelkę czy krem zapisujesz raz jako półprodukt i dodajesz do wielu tortów. Wybierasz średnicę rantu i jednym kliknięciem przeliczasz proporcje.', 'Yes. Save a sponge, jelly or cream once and reuse it in multiple cakes. Choose the new pan diameter and scale the quantities in one click.')],
    [tr('Co się stanie z moimi recepturami po 30-dniowym okresie próbnym?', 'What happens to my recipes after the 30-day trial?'),
      tr('Nic nie przepada. Twoje dane pozostają bezpiecznie zapisane. Po przedłużeniu dostępu od razu wracasz do pracy na swoich recepturach.', 'Nothing is lost. Your data stays safely stored. Once you renew access, you can pick up right where you left off.')],
  ];
  async function openDemo() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await startDemo(language);
      window.scrollTo(0,0);
    } catch (e) {
      setError(String(e).includes('429:') ? 'limit' : 'failed');
      setBusy(false);
    }
  }
  function actions(bottom = false) {
    return <div className={bottom ? 'mt-10 text-center' : 'mt-8'}>
      <div className={`flex gap-3 flex-col sm:flex-row flex-wrap ${bottom ? 'justify-center sm:flex-row-reverse' : ''}`}>
        <Button asChild className="h-[52px] px-5 lg:max-xl:px-3 lg:max-xl:text-[13px] font-semibold rounded-xl bg-[#2B1B17]">
          <Link to={signup}>{tr('Załóż darmowe konto (30 dni)','Create a free account (30 days)')} <ArrowRight /></Link>
        </Button>
        <Button variant="outline" className="h-[52px] px-5 lg:max-xl:px-3 lg:max-xl:text-[13px] rounded-xl font-semibold border-[#b9a699] bg-transparent" onClick={openDemo} disabled={busy} aria-busy={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <CirclePlay />}
          {busy ? tr('Otwieram demo…','Opening demo…') : bottom ? tr('Wypróbuj Demo (bez rejestracji)','Try the demo (no sign-up)') : tr('Wypróbuj wersję Demo','Try the interactive demo')}
        </Button>
      </div>
      {error && <p role="alert" className="text-destructive text-sm mt-3">{error === 'limit' ? tr('Zbyt wiele prób. Spróbuj za minutę.','Too many attempts. Try again in a minute.') : tr('Nie udało się otworzyć demo. Spróbuj ponownie.','Could not start the demo. Please try again.')}</p>}
    </div>;
  }
  return <div className="bg-[#F7F3EE] text-[#2B1B17]">
    <header className="border-b border-[#E6DDD2]">
      <nav className={`${width} flex flex-wrap items-center justify-between py-4 md:py-5 gap-3 text-sm font-medium`}>
        <a href="#" className="flex items-center gap-3 font-heading text-[22px] tracking-tight font-bold"><img src="/logo-pastry-pro-dark.png" className="size-11 rounded-xl" alt="" />Pastry Pro</a>
        <div className="order-last lg:order-none flex w-full lg:w-auto justify-between lg:gap-5 xl:gap-8 text-[13px] sm:text-sm text-[#59463c] pt-2 lg:pt-0">
          <a href="#features" className="hover:underline">{tr('Funkcje','Features')}</a>
          <a href="#steps" className="hover:underline">{tr('Jak to działa','How it works')}</a>
          <a href="#about" className="hover:underline">{tr('O twórcy','About the creator')}</a>
        </div>
        <div className="flex items-center gap-1 font-semibold text-xs sm:ml-auto lg:ml-0" aria-label={tr('Język','Language')}>
          {(['pl','en'] as const).map(lang => <button key={lang} onClick={() => setGuestLanguage(lang)} disabled={busy} aria-pressed={language === lang}
            className={`uppercase px-2 py-2 rounded-md ${lang === language ? 'bg-[#E6DDD2]' : 'text-muted-foreground hover:bg-muted'}`}>{lang}</button>)}
        </div>
        <div className="flex items-center justify-between w-full sm:w-auto sm:gap-6">
          <Link to="/login" className="hover:underline font-semibold">{t('login.signIn')}</Link>
          <Button asChild className="font-semibold h-11 rounded-xl px-5"><Link to={signup}>{tr('Załóż darmowe konto','Create a free account')}</Link></Button>
        </div>
      </nav>
    </header>
    <main>
      <section id="top" className={`${width} grid lg:grid-cols-[1fr_0.96fr] gap-9 xl:gap-14 items-center py-10 md:py-16 xl:py-[76px]`}>
        <div>
          <div className="flex items-center gap-3 uppercase font-mono font-medium text-[12px] tracking-[0.13em] text-[#885b3b]"><span className="w-9 h-px bg-accent" />{tr('Dla pracowni cukierniczych','For pastry kitchens')}</div>
          <h1 className="mt-5 font-bold tracking-[-0.057em] text-[clamp(2.15rem,10vw,3.5rem)] lg:text-[clamp(2.4rem,5vw,4.35rem)] leading-[1.075]">
            {pl ? <>Koniec z Excelem<br /> w pracowni<br /> <span className="text-[#A47551]">cukierniczej.</span></> : <>Leave Excel<br /> behind in your<br /> <span className="text-[#A47551]">pastry kitchen.</span></>}
          </h1>
          <p className="mt-6 max-w-[545px] text-base xl:text-[18px] leading-[1.65] text-[#65544a]">{tr('Receptury z półproduktami, przelicznik rantów, realny Food Cost z VAT i lista zakupów na telefon — stworzone przez cukiernika dla pracowni i twórców tortów.','Recipes with reusable components, pan scaling, real food costs with VAT and a shopping list on your phone — built by a pastry chef for pastry kitchens and cake makers.')}</p>
          {actions()}
          <p className="flex gap-2 items-center mt-4 text-[13px] text-muted-foreground"><Check size={16} className="text-accent" />{tr('30 dni za darmo, bez podawania karty','30 days free, no card required')}</p>
        </div>
        <Film pl={pl} />
      </section>
      <section id="features" className="bg-[#fffdfa] border-y border-[#E6DDD2] py-14 lg:py-[72px]">
        <div className={width}>
          <h2 className={heading}>{tr('Co zyskujesz w Pastry Pro','What you get with Pastry Pro')}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 mt-10">
            {features.map(([Icon,title,description]) => <article key={title} className="rounded-2xl p-6 lg:p-8 bg-white border border-[#E6DDD2]">
              <span className="grid place-items-center bg-[#F7F3EE] text-[#996645] size-12 rounded-xl"><Icon strokeWidth={1.7} /></span>
              <h3 className="font-bold text-xl mt-5 tracking-tight">{title}</h3>
              <p className="text-[15px] text-muted-foreground leading-relaxed mt-2">{description}</p>
            </article>)}
          </div>
        </div>
      </section>
      <section id="steps" className={`${width} py-16 lg:py-20`}>
        <h2 className={heading}>{tr('Jak zacząć w 3 krokach','Get started in 3 steps')}</h2>
        <ol className="grid md:grid-cols-3 gap-8 mt-12">{steps.map((step,i) => <li key={step} className="flex gap-4 items-start font-heading font-semibold text-lg">
          <span className="font-mono text-accent text-2xl">0{i+1}</span>{step}
        </li>)}</ol>
      </section>
      <section id="about" className={`${width} grid items-center gap-8 lg:gap-x-16 md:grid-cols-[0.8fr_1.2fr] mb-16 lg:mb-20 rounded-3xl border border-[#E6DDD2] bg-[#fffdfa] p-5 sm:p-9 lg:p-14`}>
        <div className="order-2 md:order-first">
          <figure className="bg-[#2B1B17] rounded-2xl overflow-hidden text-center text-[#F7F3EE]">
            <img src="/logo-pastry-pro-dark.png" alt="" loading="lazy" className="w-full h-52 md:h-80 lg:h-96 object-contain py-10" />
            <figcaption className="mx-5 border-t border-[#A47551]/60 py-5 text-sm">Leon Tyrała — {tr('twórca Pastry Pro','creator of Pastry Pro')}</figcaption>
          </figure>
        </div>
        <div>
          <p className="font-mono uppercase text-xs tracking-[0.12em] text-[#A47551]">{tr('OD CUKIERNIKA DLA CUKIERNIKÓW','BY A PASTRY CHEF, FOR PASTRY CHEFS')}</p>
          <h2 className={`${heading} !text-left mt-4 mb-6`}>{tr('Najlepiej wiemy, czego naprawdę brakuje nam przy blacie.', 'We know best what’s truly missing in the pastry kitchen.')}</h2>
          <div className="text-[#59463c] leading-relaxed space-y-4">
            {pl ? <>
              <p>Nazywam się <strong>Leon Tyrała</strong>. Na co dzień zajmuję się nowoczesnym cukiernictwem i pracą z czekoladą — od codziennej produkcji, przez Mistrzostwa Polski w Przygotowaniu Deseru, po Kulinarny Puchar Świata 2026 w Luksemburgu, gdzie jako cukiernik reprezentacji Polski zdobyliśmy 1. miejsce i dwa złote medale.</p>
              <p>Pastry Pro powstało dokładnie tam, gdzie widać każdą niedoskonałość narzędzi: przy blacie, pod presją czasu i co do grama. Większość programów gastronomicznych powstaje pod restauracje — brakuje w nich półproduktów, szybkiego przeliczania rantów i realnej wyceny wyrobów razem z opakowaniem i VAT-em. Dlatego stworzyłem narzędzie, które sam chciałem mieć na telefonie w pracy: szybkie, przejrzyste co do złotówki i uwalniające od Excela.</p>
            </> : <>
              <p>My name is <strong>Leon Tyrała</strong>. I work in modern pastry and chocolate, from daily production to competing in the Polish Dessert Championships. At the 2026 Culinary World Cup in Luxembourg, I represented Poland as the team’s pastry chef. We took first place and won two gold medals.</p>
              <p>I built Pastry Pro where every shortcoming of a tool shows up: at the workbench, under time pressure, when every gram counts. Most kitchen software is designed for restaurants. It doesn’t let you reuse components, quickly scale a recipe to a different cake ring or price a cake with packaging and VAT included. So I built the tool I wanted on my phone at work: quick to use, clear down to the last złoty, and a way to leave Excel behind.</p>
            </>}
          </div>
        </div>
        <ul className="order-3 md:col-span-2 grid lg:grid-cols-3 gap-3 lg:gap-5">
          {awards.map(([Icon, title, detail]) => <li key={title} className="flex gap-3 items-start rounded-2xl border border-[#E6DDD2] bg-[#F7F3EE] p-4 lg:p-5">
            <Icon size={24} strokeWidth={1.7} aria-hidden="true" className="shrink-0 text-[#A47551]" />
            <div>
              <h3 className="font-bold leading-snug">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
            </div>
          </li>)}
        </ul>
      </section>
      <section className="border-y border-[#E6DDD2] bg-[#fffdfa] py-14 lg:py-20">
        <div className={`${width} max-w-3xl`}>
          <h2 className={heading}>{tr('Najczęściej zadawane pytania','Frequently asked questions')}</h2>
          <Accordion type="single" collapsible className="mt-8">
            {questions.map(([question,answer],i) => <AccordionItem key={i} value={`faq-${i}`}>
              <AccordionTrigger className="text-left font-semibold py-5 gap-5 [&>svg]:text-accent">{question}</AccordionTrigger>
              <AccordionContent className="text-base leading-relaxed text-muted-foreground pr-6 pb-5">{answer}</AccordionContent>
            </AccordionItem>)}
          </Accordion>
        </div>
      </section>
      <section className={`${width} text-center py-16 lg:py-20`}>
        <p className="font-mono uppercase text-xs tracking-[0.12em] text-[#885b3b]">{tr('Dlaczego to się zwraca', 'Why it pays off')}</p>
        <h2 className={`${heading} mt-4 mx-auto max-w-3xl`}>{tr('Jeden źle wyceniony tort kosztuje więcej niż miesiąc z Pastry Pro.', 'One underpriced cake costs more than a month of Pastry Pro.')}</h2>
        <p className="mt-6 mx-auto max-w-2xl leading-relaxed text-[#59463c]"><strong>{tr('30 dni pełnego dostępu za darmo (bez podawania karty)', '30 days of full access for free (no card required)')}</strong> {tr('— sprawdź na własnych recepturach, czy oszczędza Ci czas i pilnuje marży.', '— try it with your own recipes to see how much time you save and how it helps protect your margins.')}</p>
        <ul className="mt-8 mx-auto w-fit flex flex-col lg:flex-row gap-4 lg:gap-8 text-sm text-left">
          {[tr('Zero zobowiązań na start','No commitment to get started'),tr('100% prywatności Twoich receptur','Your recipes are 100% private'),tr('Działa od razu na telefonie i komputerze (PWA)','Works right away on mobile and desktop (PWA)')].map(item => <li key={item} className="flex gap-2"><Check size={18} className="text-accent shrink-0" />{item}</li>)}
        </ul>
        {actions(true)}
        <InstallAppDialog placement="landing" />
      </section>
    </main>
    <footer className="bg-[#2B1B17] py-7 text-[#F7F3EE] text-center text-sm">Pastry Pro — by Leon Tyrała</footer>
  </div>;
}
