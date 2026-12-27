import { Card, CardContent } from "@/components/ui/card";
import { legalReady, seller, termsVersion } from "@shared/legal";

type Section = [string, string[]];

function terms(pl: boolean, who: string): Section[] {
  return pl ? [
    ["1. Usługodawca", [`Pastry Pro prowadzi ${who}. Kontakt: ${seller.email}.`]],
    ["2. Usługa", ["Pastry Pro to aplikacja internetowa do zapisywania receptur i składników, liczenia kosztów i porcji, planowania produkcji oraz tworzenia kart PDF. Ma też funkcje AI: odczyt zdjęć przepisów i faktur, asystenta i szacowanie wartości odżywczych.", "Potrzebne są: internet, aktualna przeglądarka z włączoną obsługą cookies oraz adres e-mail. Do zdjęć potrzebny jest aparat lub plik z obrazem."]],
    ["3. Konto i okres próbny", ["Umowa o prowadzenie konta zostaje zawarta po rejestracji i akceptacji regulaminu. Potrzebny jest e-mail, login i hasło. Adres e-mail potwierdzasz linkiem.", "Nowe konto ma 30 dni bezpłatnego dostępu. Karta płatnicza nie jest wymagana, a po okresie próbnym nie pobieramy żadnej opłaty automatycznie.", "Chroń hasło i nie udostępniaj konta innym firmom."]],
    ["4. Płatny dostęp", ["Dostęp płatny trwa 12 miesięcy. Cenę i sposób płatności podajemy przed zamówieniem. Umowa zostaje zawarta po potwierdzeniu warunków, a dostęp włącza administrator lub, przy zakupie online, aplikacja po potwierdzeniu jednorazowej płatności przez Stripe. Okres 12 miesięcy liczymy od końca bieżącego dostępu (także próbnego) lub od aktywacji, jeśli dostęp już wygasł. Płatności oznaczone jako testowe nie stanowią zakupu i nie powodują obciążenia.", "Dostęp nie odnawia się automatycznie. Po jego wygaśnięciu aplikacja jest zablokowana, ale dane nie są od razu usuwane i wracają po przedłużeniu."]],
    ["5. Twoje treści i zasady korzystania", ["Receptury, zdjęcia i inne treści pozostają Twoje. Przetwarzamy je tylko po to, by świadczyć usługę.", "Administrator może zajrzeć do danych konta, gdy jest to potrzebne do pomocy technicznej, bezpieczeństwa lub spełnienia Twojej prośby (np. przeniesienia receptur).", "Nie wolno dodawać treści bezprawnych, naruszać cudzych praw, obchodzić zabezpieczeń ani przeciążać usługi. Jeśli udostępniasz przepis publicznym linkiem, może go zobaczyć każdy, kto ma link."]],
    ["6. Funkcje AI i obliczenia", ["Wyniki AI, koszty, alergeny i wartości odżywcze są pomocnicze i mogą zawierać błędy. Sprawdź je przed użyciem, zwłaszcza przed podaniem informacji klientom. Za oznakowanie swoich produktów odpowiadasz Ty.", "Funkcje AI mają limity użycia."]],
    ["7. Reklamacje", [`Reklamację wyślij na ${seller.email}. Opisz problem, podaj login i czego oczekujesz. Odpowiemy w ciągu 14 dni.`, "Konsumentowi i przedsiębiorcy na prawach konsumenta przysługują prawa dotyczące zgodności usługi cyfrowej z umową z ustawy o prawach konsumenta. Możesz też skorzystać z pomocy rzecznika konsumentów lub pozasądowych sposobów rozwiązywania sporów, np. przy wojewódzkim inspektorze Inspekcji Handlowej."]],
    ["8. Odstąpienie od umowy", [`Konsument oraz osoba prowadząca jednoosobową działalność, dla której umowa nie ma charakteru zawodowego, może odstąpić od umowy w ciągu 14 dni od jej zawarcia bez podania przyczyny. Wystarczy wiadomość na ${seller.email}, np. „Odstępuję od umowy dotyczącej dostępu do Pastry Pro, login: …”.`, "Zwrot płatności nastąpi w ciągu 14 dni, tym samym sposobem, chyba że uzgodnimy inaczej. Jeśli na Twoje wyraźne żądanie płatny dostęp zaczął działać przed upływem tego terminu, możemy zatrzymać część opłaty odpowiadającą wykorzystanemu czasowi."]],
    ["9. Zakończenie i usunięcie konta", [`Możesz w każdej chwili przestać korzystać z usługi i poprosić o usunięcie konta, pisząc na ${seller.email}. Wcześniej pobierz kopię przepisów w aplikacji.`, "Możemy wypowiedzieć umowę z 14-dniowym wyprzedzeniem z ważnego powodu: poważnego naruszenia regulaminu, zakończenia działania usługi lub zmiany przepisów. Przy działaniu bezprawnym możemy od razu zablokować konto. Niewykorzystaną opłatę zwracamy, jeśli przyczyna nie leży po Twojej stronie."]],
    ["10. Dane powierzone", ["Jeśli jako firma wpisujesz dane osobowe innych osób (np. kontakt do dostawcy), Ty jesteś ich administratorem. Powierzasz nam ich przechowywanie na czas trwania umowy, wyłącznie w celu świadczenia usługi. Stosujemy zabezpieczenia i korzystamy z podwykonawców wymienionych w polityce prywatności."]],
    ["11. Zmiany i prawo", ["O ważnych zmianach regulaminu poinformujemy e-mailem lub w aplikacji co najmniej 14 dni wcześniej. Jeśli się nie zgadzasz, możesz wypowiedzieć umowę.", "Stosujemy prawo polskie. Nie ogranicza to praw, które przysługują konsumentom na podstawie przepisów."]],
  ] : [
    ["1. Provider", [`Pastry Pro is run by ${who}. Contact: ${seller.email}.`]],
    ["2. Service", ["Pastry Pro is a web app for storing recipes and ingredients, costing and scaling, production planning and PDF sheets. It includes AI features: reading recipe and invoice photos, an assistant and nutrition estimates.", "You need internet access, an up-to-date browser with cookies enabled and an email address. Photo features need a camera or an image file."]],
    ["3. Account and trial", ["The account agreement is concluded when you register and accept these terms. An email, username and password are required. You confirm the email with a link.", "A new account has 30 days of free access. No card is required and nothing is charged automatically after the trial.", "Protect your password and do not share the account with other businesses."]],
    ["4. Paid access", ["Paid access lasts 12 months. Price and payment method are given before you order. The agreement is concluded once you confirm the conditions; the administrator activates access or, for online purchases, access starts automatically after Stripe confirms a one-time payment. The 12 months run from the end of current access (including a trial) or from activation if access has expired. Test payments are not purchases and incur no charge.", "Access does not renew automatically. After it expires the app is locked, but data is not immediately deleted and returns when access is renewed."]],
    ["5. Your content and acceptable use", ["Your recipes, photos and other content remain yours. We process them only to provide the service.", "The administrator may view account data when needed for support, security or to fulfil your request (for example moving recipes).", "Do not add unlawful content, infringe others' rights, bypass security or overload the service. Anyone with a public recipe link you create can view that recipe."]],
    ["6. AI and calculations", ["AI results, costs, allergens and nutrition values are aids and may be wrong. Check them before use, especially before informing your customers. You are responsible for labelling your products.", "AI features have usage limits."]],
    ["7. Complaints", [`Send complaints to ${seller.email} with the problem, your username and what you expect. We reply within 14 days.`, "Consumers and sole traders with consumer rights have the statutory rights concerning conformity of digital services. You may also seek help from a consumer ombudsman or out-of-court dispute resolution, such as the regional Trade Inspection."]],
    ["8. Right of withdrawal", [`Consumers, and sole traders for whom the contract is not professional in nature, may withdraw within 14 days of concluding it without giving a reason. Email ${seller.email}, for example: “I withdraw from the Pastry Pro access agreement, username: …”.`, "We refund within 14 days using the same method unless agreed otherwise. If paid access started during that period at your express request, we may keep the part of the fee matching the time used."]],
    ["9. Termination and deletion", [`You may stop using the service at any time and ask us to delete the account at ${seller.email}. Download a copy of your recipes in the app first.`, "We may terminate with 14 days' notice for a valid reason: a serious breach, closing the service or a change in law. We may block unlawful activity immediately. Unused fees are refunded unless the reason is on your side."]],
    ["10. Entrusted data", ["If as a business you enter other people's personal data (such as a supplier contact), you are its controller. You entrust us with storing it for the duration of the agreement, only to provide the service. We protect it and use the processors listed in the privacy policy."]],
    ["11. Changes and law", ["We announce important changes by email or in the app at least 14 days ahead. If you disagree, you may terminate.", "Polish law applies, without limiting consumers' statutory rights."]],
  ];
}

function privacy(pl: boolean, who: string): Section[] {
  return pl ? [
    ["Administrator danych", [`${who}. W sprawach danych pisz na ${seller.email}.`]],
    ["Jakie dane i po co", ["Konto: login, e-mail, nazwa pracowni, hasło (zapisane tylko jako skrót), język, daty logowania i dostępu. Treści: receptury, składniki, ceny, dostawcy, plany, ustawienia i logo pracowni, rozmowy z asystentem, wiadomości o subskrypcji. Technicznie: adres IP, logi serwera i liczniki użycia AI.", "Podstawy prawne: wykonanie umowy (art. 6 ust. 1 lit. b RODO), obowiązki prawne, np. podatkowe i konsumenckie (lit. c), oraz nasz uzasadniony interes: bezpieczeństwo, obsługa zgłoszeń i roszczeń (lit. f).", "Podanie danych jest dobrowolne, ale bez loginu, e-maila i hasła nie da się założyć konta."]],
    ["Komu powierzamy dane", ["Stripe (obsługa płatności online: identyfikator zamówienia, kwota i dane podane w formularzu Stripe), Render (serwer i baza danych), Resend (wysyłka e-maili), Zoho (skrzynka kontaktowa), OpenAI (funkcje AI) oraz Google (czcionki wczytywane na stronie; Google otrzymuje adres IP).", "Część dostawców działa w USA. Przekazanie danych poza Europejski Obszar Gospodarczy odbywa się na podstawie zabezpieczeń z RODO, takich jak Data Privacy Framework lub standardowe klauzule umowne."]],
    ["Zdjęcia i AI", ["Gdy sam użyjesz funkcji AI, wysyłamy do OpenAI potrzebne dane: zdjęcie przepisu lub faktury, treść pytania i powiązane receptury lub składniki. Pastry Pro nie przechowuje przesłanych zdjęć po ich odczytaniu.", "OpenAI domyślnie nie trenuje modeli na danych z API, ale może je przechowywać do 30 dni w celu wykrywania nadużyć. Nie wysyłaj zdjęć z danymi, które nie są potrzebne. Nie podejmujemy wobec Ciebie zautomatyzowanych decyzji wywołujących skutki prawne."]],
    ["Jak długo", ["Dane konta i treści przechowujemy do usunięcia konta, także po wygaśnięciu dostępu. Po usunięciu znikają login, dane kontaktowe, receptury i plany. Pozycje bazy składników zostają odłączone od konta; na prośbę usuwamy także je.", "Sesja logowania trwa do 7 dni. Historia zmian dostępu, dokumenty rozliczeniowe i korespondencja mogą być przechowywane przez czas wymagany przepisami lub do przedawnienia roszczeń. Kopie i logi u dostawców wygasają zgodnie z ich cyklem."]],
    ["Twoje prawa", [`Masz prawo dostępu do danych, sprostowania, usunięcia, ograniczenia, przeniesienia oraz sprzeciwu wobec przetwarzania opartego na uzasadnionym interesie. Napisz na ${seller.email}.`, "Możesz złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych."]],
    ["Cookies i pamięć urządzenia", ["Używamy tylko tego, co potrzebne do działania: cookie sesji logowania (do 7 dni), zapamiętania układu menu, języka i stanu wylogowania w przeglądarce oraz pamięci podręcznej aplikacji. Nie używamy cookies reklamowych ani analitycznych.", "Możesz je usunąć w ustawieniach przeglądarki; po usunięciu trzeba się zalogować ponownie."]],
  ] : [
    ["Data controller", [`${who}. For data matters write to ${seller.email}.`]],
    ["What data and why", ["Account: username, email, studio name, password (stored only as a hash), language, login and access dates. Content: recipes, ingredients, prices, suppliers, plans, studio settings and logo, assistant conversations, subscription messages. Technical: IP address, server logs and AI usage counters.", "Legal bases: performing the contract (Art. 6(1)(b) GDPR), legal obligations such as tax and consumer law (c), and our legitimate interests in security, support and claims (f).", "Providing data is voluntary, but an account needs a username, email and password."]],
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
