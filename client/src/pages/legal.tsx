import { Card, CardContent } from "@/components/ui/card";
import { legalReady, seller, termsVersion } from "@shared/legal";

import {terms,type Section} from '@shared/terms';

function privacy(pl: boolean, who: string): Section[] {
  return pl ? [
    ["Administrator danych", [`${who}. W sprawach danych pisz na ${seller.email}.`]],
    ["Jakie dane i po co", ["Konto: login, e-mail, nazwa pracowni, hasło (zapisane tylko jako skrót), język, daty logowania i dostępu. Treści: receptury, składniki, ceny, dostawcy, plany, ustawienia i logo pracowni, rozmowy z asystentem, wiadomości o subskrypcji. Technicznie: adres IP, logi serwera i liczniki użycia AI.", "Podstawy prawne: wykonanie umowy (art. 6 ust. 1 lit. b RODO), obowiązki prawne, np. podatkowe i konsumenckie (lit. c), oraz nasz uzasadniony interes: bezpieczeństwo, obsługa zgłoszeń i roszczeń (lit. f).", "Podanie danych jest dobrowolne, ale bez loginu, e-maila i hasła nie da się założyć konta."]],
    ["Subskrypcje i płatności", ["Do wykonania umowy, rozliczeń i wykazania zgody zapisujemy identyfikatory zamówienia, klienta i subskrypcji, wybrany plan, kwoty, terminy, status płatności, datę akceptacji i wersję regulaminu. Stripe przyjmuje dane karty. Nie przechowujemy jej pełnego numeru ani kodu CVC. Wiadomości dotyczące umowy nie są reklamami. W symulacji używaj tylko danych testowych; podglądy wiadomości są powiązane z Twoim kontem."]],
    ["Komu powierzamy dane", ["Stripe (obsługa płatności online: identyfikator zamówienia, kwota i dane podane w formularzu Stripe), Render (serwer i baza danych), Resend (wysyłka e-maili), Zoho (skrzynka kontaktowa), OpenAI (funkcje AI) oraz Google (czcionki wczytywane na stronie; Google otrzymuje adres IP).", "Część dostawców działa w USA. Przekazanie danych poza Europejski Obszar Gospodarczy odbywa się na podstawie zabezpieczeń z RODO, takich jak Data Privacy Framework lub standardowe klauzule umowne."]],
    ["Zdjęcia i AI", ["Gdy sam użyjesz funkcji AI, wysyłamy do OpenAI potrzebne dane: zdjęcie przepisu lub faktury, treść pytania i powiązane receptury lub składniki. Pastry Pro nie przechowuje przesłanych zdjęć po ich odczytaniu.", "OpenAI domyślnie nie trenuje modeli na danych z API, ale może je przechowywać do 30 dni w celu wykrywania nadużyć. Nie wysyłaj zdjęć z danymi, które nie są potrzebne. Nie podejmujemy wobec Ciebie zautomatyzowanych decyzji wywołujących skutki prawne."]],
    ["Jak długo", ["Dane konta i treści przechowujemy do usunięcia konta, także po wygaśnięciu dostępu. Po usunięciu znikają login, dane kontaktowe, receptury i plany. Pozycje bazy składników zostają odłączone od konta; na prośbę usuwamy także je.", "Sesja logowania trwa do 7 dni. Historia zmian dostępu, dokumenty rozliczeniowe i korespondencja mogą być przechowywane przez czas wymagany przepisami lub do przedawnienia roszczeń. Kopie i logi u dostawców wygasają zgodnie z ich cyklem."]],
    ["Twoje prawa", [`Masz prawo dostępu do danych, sprostowania, usunięcia, ograniczenia, przeniesienia oraz sprzeciwu wobec przetwarzania opartego na uzasadnionym interesie. Napisz na ${seller.email}.`, "Możesz złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych."]],
    ["Cookies i pamięć urządzenia", ["Używamy tylko tego, co potrzebne do działania: cookie sesji logowania (do 7 dni), zapamiętania układu menu, języka i stanu wylogowania w przeglądarce oraz pamięci podręcznej aplikacji. Nie używamy cookies reklamowych ani analitycznych.", "Możesz je usunąć w ustawieniach przeglądarki; po usunięciu trzeba się zalogować ponownie."]],
  ] : [
    ["Data controller", [`${who}. For data matters write to ${seller.email}.`]],
    ["What data and why", ["Account: username, email, studio name, password (stored only as a hash), language, login and access dates. Content: recipes, ingredients, prices, suppliers, plans, studio settings and logo, assistant conversations, subscription messages. Technical: IP address, server logs and AI usage counters.", "Legal bases: performing the contract (Art. 6(1)(b) GDPR), legal obligations such as tax and consumer law (c), and our legitimate interests in security, support and claims (f).", "Providing data is voluntary, but an account needs a username, email and password."]],
    ["Subscriptions and payments", ["To provide service, handle billing and document consent we record order, customer and subscription identifiers, plan, amounts, dates, payment status, acceptance time and terms version. Stripe receives card details. We do not store full card numbers or CVC codes. Contract messages are not marketing. Use test details only in simulations; message previews are linked to your account."]],
    ["Who processes data for us", ["Stripe (online payments: order reference, amount and details entered in Stripe Checkout), Render (server and database), Resend (email delivery), Zoho (contact mailbox), OpenAI (AI features) and Google (web fonts; Google receives your IP address).", "Some providers operate in the USA. Transfers outside the European Economic Area rely on GDPR safeguards such as the Data Privacy Framework or standard contractual clauses."]],
    ["Photos and AI", ["When you use an AI feature we send OpenAI what is needed: the recipe or invoice photo, your question and related recipes or ingredients. Pastry Pro does not keep uploaded photos after reading them.", "OpenAI does not train on API data by default but may keep it up to 30 days for abuse monitoring. Do not send unnecessary data in photos. We make no automated decisions with legal effects about you."]],
    ["How long", ["Account data and content are kept until the account is deleted, including after access expires. Deletion removes login, contact data, recipes and plans. Ingredient list entries are detached from the account; on request we delete them too.", "A login session lasts up to 7 days. Access change history, billing documents and correspondence may be kept as required by law or until claims expire. Provider backups and logs expire on their own cycles."]],
    ["Your rights", [`You may access, correct, delete, restrict and port your data, and object to processing based on legitimate interests. Write to ${seller.email}.`, "You may complain to the President of the Polish Personal Data Protection Office."]],
    ["Cookies and device storage", ["We use only what the app needs: a login session cookie (up to 7 days), menu layout, language and sign-out state in your browser, and the app cache. No advertising or analytics cookies.", "You can clear them in your browser; you will then need to sign in again."]],
  ];
}

// Standalone: readable before registration and while signed in.
export default function Legal({ kind }: { kind: "terms" | "privacy" }) {
  const lang = new URLSearchParams(window.location.search).get("lang") || navigator.language;
  const pl = !lang.startsWith("en");
  const who = [seller.name, seller.address, seller.nip && `NIP ${seller.nip}`].filter(Boolean).join(", ");
  const sections = kind === "terms" ? terms(pl, who) : privacy(pl, who);
  const other = kind === "terms" ? "/prywatnosc" : "/regulamin";
  return (
    <main className="min-h-screen login-bg px-4 py-8">
      <Card className="mx-auto max-w-2xl">
        <CardContent className="p-6 sm:p-8 space-y-6">
          <a href="/" className="text-sm underline inline-block py-2">{pl ? "Wróć do Pastry Pro" : "Back to Pastry Pro"}</a>
          <h1 className="text-2xl font-bold">
            {kind === "terms" ? (pl ? "Regulamin Pastry Pro" : "Pastry Pro terms of service") : (pl ? "Polityka prywatności" : "Privacy policy")}
          </h1>
          <p className="text-sm text-muted-foreground">{pl ? "Wersja" : "Version"} {termsVersion}</p>
          {!legalReady() && <p role="alert" className="rounded-lg bg-muted p-3 text-sm font-medium">{pl ? "Projekt — dokument jeszcze nie obowiązuje." : "Draft — this document is not yet in force."}</p>}
          {sections.map(([title, paragraphs]) => (
            <section key={title} className="space-y-2">
              <h2 className="font-semibold text-lg">{title}</h2>
              {paragraphs.map((p) => <p key={p} className="text-sm leading-relaxed">{p}</p>)}
            </section>
          ))}
          <div className="flex flex-wrap gap-4 text-sm border-t pt-4">
            <a className="underline py-2" href={`${other}?lang=${pl ? "pl" : "en"}`}>{kind === "terms" ? (pl ? "Polityka prywatności" : "Privacy policy") : (pl ? "Regulamin" : "Terms")}</a>
            <a className="underline py-2" href={`${window.location.pathname}?lang=${pl ? "en" : "pl"}`}>{pl ? "English" : "Polski"}</a>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
