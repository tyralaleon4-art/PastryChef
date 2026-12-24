# Odzyskiwanie receptur Pastry Pro

## Trzy niezależne mechanizmy aplikacji

- **Przepisy → Kosz**: od chwili przeniesienia przez 720 godzin właściciel może przywrócić ten sam rekord. Usunięcie wyłącza link publiczny. Przywrócenie nie włącza go ponownie. Przepisy używane w planach (również archiwalnych) lub jako półprodukty przywracalnych/aktywnych przepisów są chronione. Po terminie rekord nie jest fizycznie kasowany. Wcześniejsze nieaktywne rekordy bez daty usunięcia nie mają sztucznie przypisanego terminu.
- **Nowy przepis / Edycja**: osobny szkic na koncie dla nowego przepisu oraz dla każdego edytowanego przepisu. Wymaga połączenia. Przed wyjściem sprawdź komunikat o zapisie. Zamknięcie zachowuje szkic, „Odrzuć szkic” usuwa go po potwierdzeniu, zapisanie receptury kończy edycję. Skan i formularz weryfikacji zdjęcia nie są szkicami.
- **Ustawienia → Eksport**: przygotowanie prywatnego pliku JSON, osobny przycisk pobrania oraz udostępnianie, jeśli urządzenie obsługuje ten typ pliku. Zawiera nieaktywne receptury oraz relacje według identyfikatorów; nie zawiera linków udostępniania, haseł, sesji ani szkiców. Nie jest kopią całej bazy. Brak automatycznego importu tego pliku.

## Przed wydaniem na zewnętrzny Render PostgreSQL

Ustal, czy usługa rzeczywiście korzysta z tej bazy, sprawdź dostępne punkty odzyskiwania i zatwierdź zmianę. Dla zewnętrznej bazy Render (host w domenie render.com lub wewnętrzna nazwa dpg- na Renderze) istniejący mechanizm zgodności przy uruchomieniu dodaje brakujące pole daty usunięcia oraz tabelę szkiców. Nie wymaga osobnego ręcznego polecenia. Nie modyfikuje dawnych dat usunięcia. W przypadku innej zewnętrznej bazy uzgodnij aktualizację schematu przed wydaniem.

## Kopie u operatora – procedura właściciela, nie potwierdzenie uruchomienia

1. Render Dashboard → właściwa baza → Recovery. Sprawdź włączenie, najnowszy punkt, okno odzyskiwania, region, szyfrowanie, uprawnienia i dostęp do powiadomień. Przyznaj dostęp do odtwarzania tylko upoważnionym administratorom, stosuj MFA. Nie przesyłaj adresu połączenia ani eksportów przez czat. Nie umieszczaj kopii w Git.
2. Według [Render](https://render.com/docs/postgresql-backups) płatna baza ma ciągłe kopie w regionie bazy (Hobby: 3 dni; Pro i wyższe: 7 dni). Ręczne eksporty są przechowywane 7 dni. Free nie ma tych mechanizmów. Nie myl 30 dni w koszu z retencją operatora. Osobny region/składowanie poza dostawcą wymaga oddzielnej decyzji.
3. Ustal osobę odpowiedzialną za codzienne sprawdzenie dostępności najnowszego punktu i eskalację braków do właściciela i operatora. [Webhook Render](https://render.com/docs/webhooks) `postgres_backup_failed` dotyczy ręcznych eksportów, nie jest gwarancją monitorowania PITR. Nie zakładaj, że alerty działają bez testu dostarczenia.
4. Przed sprzedażą i co kwartał, po akceptacji kosztów, odtwórz wybrany punkt w oddzielnej, ograniczonej instancji. Nie zmieniaj połączenia działającej aplikacji. Porównaj liczności i zawartość tabel według stanu na ten sam moment, właścicieli, kategorie, gramatury, półprodukty i pozycje planów. Wyłącz wysyłkę poczty i dostęp publiczny w środowisku prób. Nie przenoś aktywnych sesji. Udokumentuj datę, czas próby, wynik i rozbieżności. Nie przełączaj produkcji bez oddzielnej zgody.

## Próba deweloperska 2026-12-24

Jednorazowy eksport schematu publicznego z pominięciem danych sesji, odtworzony w oddzielnym, lokalnym PostgreSQL 16 bez nasłuchiwania TCP. Porównanie liczności i posortowanych skrótów wierszy 14 tabel oraz złączeń: 34 receptury, 335 składników, 171 powiązań składników, 4 powiązania półproduktów i 16 pozycji planów. Zgodność pełna dla badanego zakresu. Katalog tymczasowy i instancję usunięto. Próba nie potwierdza stanu Render ani produkcyjnej retencji.
