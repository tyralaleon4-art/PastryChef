---
name: Product direction
description: Durable product and account-isolation decisions for the Pastry Pro recipe app
---

# Pastry Pro — product direction

The app is being sold commercially to Polish patisserie / commercial-kitchen
clients as **yearly per-user access** (~500 zł). The business model relies on the
existing per-user data isolation + admin user management: the admin creates an
account per paying buyer.

**Why:** owner sells access; there is no self-serve billing, so admin-created
accounts are the delivery mechanism.

**How to apply:**
- The product name is **Pastry Pro**, attributed as **by Leon Tyrała**.
- Each account chooses **Polish or English** in its profile, with Polish as the
  default. Never mix interface languages; user-entered content is not translated.
- Currency remains **PLN** in both language versions.
- Ingredients and ingredient categories are one shared catalog visible and
  editable by every authenticated user. Keep recipes, inventory logs, and
  production plans isolated to their owning account.
- Owner communicates in Polish — respond in simple Polish.
- Keep the chocolate-and-cream identity described in replit.md. Don't reintroduce
  the former gold accents or Playfair Display headings.
- Keep stock, stock thresholds and expiry out of the ingredients catalog and form.
  **Why:** the user wants a pricing and supplier catalog without deleting any
  existing PostgreSQL columns or tables on Render.
- Don't ship non-functional UI (e.g. settings toggles that only write
  localStorage and do nothing) — it reads as unfinished for a paid product.
