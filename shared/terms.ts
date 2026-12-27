import { seller } from "./legal";
import { plans } from "./subscription";
export type Section = [string, string[]];

export function terms(pl: boolean, who: string): Section[] {
  return pl
    ? [
        [
          "1. Usługodawca",
          [`Pastry Pro prowadzi ${who}. Kontakt: ${seller.email}.`],
        ],
        [
          "2. Usługa",
          [
            "Pastry Pro to aplikacja internetowa do zapisywania receptur i składników, liczenia kosztów i porcji, planowania produkcji oraz tworzenia kart PDF. Ma też funkcje AI: odczyt zdjęć przepisów i faktur, asystenta i szacowanie wartości odżywczych.",
            "Potrzebne są: internet, aktualna przeglądarka z włączoną obsługą cookies oraz adres e-mail. Do zdjęć potrzebny jest aparat lub plik z obrazem.",
          ],
        ],
        [
          "3. Konto i okres próbny",
          [
            "Umowa o prowadzenie konta zostaje zawarta po rejestracji i akceptacji regulaminu. Potrzebny jest e-mail, login i hasło. Adres e-mail potwierdzasz linkiem.",
            "Nowe konto ma 30 dni bezpłatnego dostępu bez podawania karty. Jeśli nie zamówisz osobno subskrypcji, po okresie próbnym nie pobierzemy żadnej opłaty.",
            "Chroń hasło i nie udostępniaj konta innym firmom.",
          ],
        ],
        [
          "4. Plany, płatności i rezygnacja",
          [
            `Subskrypcja miesięczna kosztuje ${plans.month} zł za miesiąc. Roczna kosztuje ${plans.year} zł pobierane jednorazowo za każdy rok (równowartość 57,50 zł miesięcznie, nie raty). Oba plany dają ten sam zakres funkcji. Symulacja oznaczona TEST nie stanowi zakupu ani zobowiązania do zapłaty.`,
            "Dotychczasowy dostęp jednorazowy i samo założenie konta nie uruchamiają subskrypcji. Umowę subskrypcji zawierasz na czas nieokreślony po wyborze planu, akceptacji regulaminu, udzieleniu wyraźnej zgody na cykliczne opłaty i potwierdzeniu zamówienia w Stripe.",
            "Pierwszą płatność pobieramy przy zakupie lub, jeśli masz jeszcze dostęp, w terminie pokazanym przed potwierdzeniem. Stripe pobiera kolejne opłaty z zapisanej metody z góry co miesiąc lub co rok. Zmiana ceny wymaga Twojej zgody. Po potwierdzeniu wpłaty dostęp włącza się automatycznie. Potwierdzenie warunków i informacje o płatnościach przekazujemy e-mailem. W trybie testowym są tylko w podglądzie.",
            "W każdej chwili przed następną opłatą możesz wyłączyć odnowienie: Ustawienia → Moja subskrypcja → Wyłącz odnowienie i potwierdź. Możesz też napisać do nas. Zachowasz dostęp do końca bieżącego okresu. Wyłączenie odnowienia nie jest odstąpieniem od umowy (pkt 8).",
            "Jeżeli płatność się nie powiedzie, Stripe może ponowić próbę. Po wygaśnięciu dotychczasowego dostępu funkcje pracowni pozostaną zablokowane do potwierdzenia wpłaty. Dane nie znikają od razu. Nadal możesz sprawdzić płatność, wyłączyć odnowienie i skontaktować się z nami.",
          ],
        ],
        [
          "5. Twoje treści i zasady korzystania",
          [
            "Receptury, zdjęcia i inne treści pozostają Twoje. Przetwarzamy je tylko po to, by świadczyć usługę.",
            "Administrator może zajrzeć do danych konta, gdy jest to potrzebne do pomocy technicznej, bezpieczeństwa lub spełnienia Twojej prośby (np. przeniesienia receptur).",
            "Nie wolno dodawać treści bezprawnych, naruszać cudzych praw, obchodzić zabezpieczeń ani przeciążać usługi. Jeśli udostępniasz przepis publicznym linkiem, może go zobaczyć każdy, kto ma link.",
          ],
        ],
        [
          "6. Funkcje AI i obliczenia",
          [
            "Wyniki AI, koszty, alergeny i wartości odżywcze są pomocnicze i mogą zawierać błędy. Sprawdź je przed użyciem, zwłaszcza przed podaniem informacji klientom. Za oznakowanie swoich produktów odpowiadasz Ty.",
            "Funkcje AI mają limity użycia.",
          ],
        ],
        [
          "7. Reklamacje",
          [
            `Reklamację wyślij na ${seller.email}. Opisz problem, podaj login i czego oczekujesz. Odpowiemy w ciągu 14 dni.`,
            "Konsumentowi i przedsiębiorcy na prawach konsumenta przysługują prawa dotyczące zgodności usługi cyfrowej z umową z ustawy o prawach konsumenta. Możesz też skorzystać z pomocy rzecznika konsumentów lub pozasądowych sposobów rozwiązywania sporów, np. przy wojewódzkim inspektorze Inspekcji Handlowej.",
          ],
        ],
        [
          "8. Odstąpienie od umowy",
          [
            `Konsument oraz osoba prowadząca jednoosobową działalność, dla której umowa nie ma charakteru zawodowego, może odstąpić od umowy w ciągu 14 dni od jej zawarcia bez podania przyczyny. Wystarczy wiadomość na ${seller.email}, np. „Odstępuję od umowy dotyczącej dostępu do Pastry Pro, login: …”.`,
            "Zwrot płatności nastąpi w ciągu 14 dni, tym samym sposobem, chyba że uzgodnimy inaczej. Jeśli na Twoje wyraźne żądanie płatny dostęp zaczął działać przed upływem tego terminu, możemy zatrzymać część opłaty odpowiadającą wykorzystanemu czasowi.",
          ],
        ],
        [
          "9. Zakończenie i usunięcie konta",
          [
            `Możesz w każdej chwili przestać korzystać z usługi i poprosić o usunięcie konta, pisząc na ${seller.email}. Wcześniej pobierz kopię przepisów w aplikacji.`,
            "Możemy wypowiedzieć umowę z 14-dniowym wyprzedzeniem z ważnego powodu: poważnego naruszenia regulaminu, zakończenia działania usługi lub zmiany przepisów. Przy działaniu bezprawnym możemy od razu zablokować konto. Niewykorzystaną opłatę zwracamy, jeśli przyczyna nie leży po Twojej stronie.",
          ],
        ],
        [
          "10. Dane powierzone",
          [
            "Jeśli jako firma wpisujesz dane osobowe innych osób (np. kontakt do dostawcy), Ty jesteś ich administratorem. Powierzasz nam ich przechowywanie na czas trwania umowy, wyłącznie w celu świadczenia usługi. Stosujemy zabezpieczenia i korzystamy z podwykonawców wymienionych w polityce prywatności.",
          ],
        ],
        [
          "11. Zmiany i prawo",
          [
            "O ważnych zmianach regulaminu poinformujemy e-mailem lub w aplikacji co najmniej 14 dni wcześniej. Jeśli się nie zgadzasz, możesz wypowiedzieć umowę.",
            "Stosujemy prawo polskie. Nie ogranicza to praw, które przysługują konsumentom na podstawie przepisów.",
          ],
        ],
      ]
    : [
        [
          "1. Provider",
          [`Pastry Pro is run by ${who}. Contact: ${seller.email}.`],
        ],
        [
          "2. Service",
          [
            "Pastry Pro is a web app for storing recipes and ingredients, costing and scaling, production planning and PDF sheets. It includes AI features: reading recipe and invoice photos, an assistant and nutrition estimates.",
            "You need internet access, an up-to-date browser with cookies enabled and an email address. Photo features need a camera or an image file.",
          ],
        ],
        [
          "3. Account and trial",
          [
            "The account agreement is concluded when you register and accept these terms. An email, username and password are required. You confirm the email with a link.",
            "New accounts get 30 days of free access without a card. Unless you separately order a subscription, you will not be charged after the trial.",
            "Protect your password and do not share the account with other businesses.",
          ],
        ],
        [
          "4. Plans, payment and cancellation",
          [
            `Monthly access costs PLN ${plans.month} per month. Annual access costs PLN ${plans.year} in one payment each year (equivalent to PLN 57.50 per month, not instalments). Both plans include the same features. TEST simulations are not purchases and do not create a payment obligation.`,
            "Registration or existing one-off access does not start a subscription. An indefinite subscription begins when you choose a plan, accept the terms, expressly agree to recurring charges and confirm the order in Stripe.",
            "The first payment is due at checkout or on the date shown before confirmation if you have access remaining. Stripe charges your saved payment method in advance every month or year. Price changes require your consent. Payment confirmation activates access automatically. Terms and payment updates are sent by email. Test mode generates previews only.",
            "Before the next charge, go to Settings → My subscription → Turn off renewal and confirm, or email us. You keep access through the current period. Cancellation is distinct from withdrawal (section 8).",
            "If payment fails Stripe may retry. Once existing access expires, kitchen features are locked until payment is confirmed. Data is not immediately deleted. You can still check payment, stop renewal or contact us.",
          ],
        ],
        [
          "5. Your content and acceptable use",
          [
            "Your recipes, photos and other content remain yours. We process them only to provide the service.",
            "The administrator may view account data when needed for support, security or to fulfil your request (for example moving recipes).",
            "Do not add unlawful content, infringe others' rights, bypass security or overload the service. Anyone with a public recipe link you create can view that recipe.",
          ],
        ],
        [
          "6. AI and calculations",
          [
            "AI results, costs, allergens and nutrition values are aids and may be wrong. Check them before use, especially before informing your customers. You are responsible for labelling your products.",
            "AI features have usage limits.",
          ],
        ],
        [
          "7. Complaints",
          [
            `Send complaints to ${seller.email} with the problem, your username and what you expect. We reply within 14 days.`,
            "Consumers and sole traders with consumer rights have the statutory rights concerning conformity of digital services. You may also seek help from a consumer ombudsman or out-of-court dispute resolution, such as the regional Trade Inspection.",
          ],
        ],
        [
          "8. Right of withdrawal",
          [
            `Consumers, and sole traders for whom the contract is not professional in nature, may withdraw within 14 days of concluding it without giving a reason. Email ${seller.email}, for example: “I withdraw from the Pastry Pro access agreement, username: …”.`,
            "We refund within 14 days using the same method unless agreed otherwise. If paid access started during that period at your express request, we may keep the part of the fee matching the time used.",
          ],
        ],
        [
          "9. Termination and deletion",
          [
            `You may stop using the service at any time and ask us to delete the account at ${seller.email}. Download a copy of your recipes in the app first.`,
            "We may terminate with 14 days' notice for a valid reason: a serious breach, closing the service or a change in law. We may block unlawful activity immediately. Unused fees are refunded unless the reason is on your side.",
          ],
        ],
        [
          "10. Entrusted data",
          [
            "If as a business you enter other people's personal data (such as a supplier contact), you are its controller. You entrust us with storing it for the duration of the agreement, only to provide the service. We protect it and use the processors listed in the privacy policy.",
          ],
        ],
        [
          "11. Changes and law",
          [
            "We announce important changes by email or in the app at least 14 days ahead. If you disagree, you may terminate.",
            "Polish law applies, without limiting consumers' statutory rights.",
          ],
        ],
      ];
}
