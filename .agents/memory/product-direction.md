---
name: Product direction
description: Durable product and account-isolation decisions for the Pastry Pro recipe app
---

# Pastry Pro — product direction

„Docelowo widzę to mniej więcej tak jak jest” — priorytetem jest sprzedaż obecnej wersji.
**Why:** użytkownik chce, żeby aplikacja zaczęła się sprzedawać.
**How to apply:** nie zakładaj, że celem jest rozbudowa o zarządzanie całą pracownią lub kolejne poziomy dostępu.

The app is being sold commercially to Polish patisserie / commercial-kitchen
clients as **monthly or yearly per-user access**. Users can sign up for a 30-day trial without a card, or try an isolated read-only demo without registration.

The owner selected renewing plans: “79 miesięcznie 690 rocznie”. Existing accounts and one-off purchases must not be enrolled without a separate opt-in.
**Why:** the owner wants the application to activate access rather than waiting for manual approval, and has not confirmed VAT treatment.
**How to apply:** do not assume a tax exemption or activate real sales without confirmation. Keep test payments separate from the Render service and its accounts.

**Why:** the owner requested „żeby można się było normalnie rejestrowac a nie tylko administrator tworzył konta”. The owner requested „samodzielna rejestracja z okresem próbnym + tryb demo, zamiast wyłącznie ręcznego tworzenia kont przez admina”.

**How to apply:**
- The product name is **Pastry Pro**, attributed as **by Leon Tyrała**.
- Each account chooses **Polish or English** in its profile, with Polish as the
  default. Never mix interface languages; user-entered content is not translated.
- Currency remains **PLN** in both language versions.
- “niech będzie baza składników która jest na początek dla każdego konta a później każdy w swoim zakresie sobie ją rozbuduje itp”.
  **Why:** the common catalog is a starting point, not a live shared workspace.
  **How to apply:** every account (including trial accounts) can manage its own ingredients and categories. Never synchronize personal edits back into the starter set or merge across accounts. Keep recipes, inventory logs and production plans private.
- Treat the historical starter snapshot as migration history, not a source of public ingredient defaults.
  **Why:** it may contain private supplier prices and test data from before the split. Do not republish those values or treat sample prices as verified quotes.
- Run integration tests and server restarts sequentially.
  **Why:** the startup migration takes exclusive PostgreSQL locks that can deadlock with the tests that copy tables.
- Owner communicates in Polish — respond in simple Polish.
- Keep the chocolate-and-cream identity described in replit.md. Don't reintroduce
  the former gold accents or Playfair Display headings.
- Keep stock, stock thresholds and expiry out of the ingredients catalog and form.
  **Why:** the user wants a pricing and supplier catalog without deleting any
  existing PostgreSQL columns or tables on Render.
- Don't ship non-functional UI (e.g. settings toggles that only write
  localStorage and do nothing) — it reads as unfinished for a paid product.
- Prioritize the installed iOS home-screen app for mobile usability checks.
  **Why:** the owner uses Pastry Pro from its icon and reported behavior different from the mobile browser preview.
  **How to apply:** distinguish narrow-viewport checks from actual iOS touch, native pickers and standalone mode. Do not report device verification based on browser sizing alone.
