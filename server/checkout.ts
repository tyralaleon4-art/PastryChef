import { registerQuarter } from "./quarter";
import type { Express } from "express";
import type Stripe from "stripe";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { plans, type Plan } from "@shared/subscription";
import {
  setupAgreements,
  checkRenewals,
  syncAgreement,
  recurringPrice,
  type Agreement,
} from "./recurring";
import { billingMessage, events } from "./billing-messages";
import { renderMail, type Mail } from "./mail";
import { termsVersion } from "@shared/legal";
import { createRateLimiter } from "./rate-limit";
import { requireAuth, getCurrentUser } from "./auth";
import { applyPayment, type Order } from "./annual-access";
import {
  sandboxOrigin,
  getUncachableStripeClient,
  syncStripe,
  safeFailure,
} from "./stripeClient";

let ready = false;
// Process persisted notifications even when the buyer closes the checkout tab.
async function reconcile() {
  const { rows } = await db.execute<
    Order & { payment: Stripe.Checkout.Session }
  >(sql`
    SELECT o.*,s._raw_data AS payment FROM sandbox_access_orders o
    JOIN stripe.checkout_sessions s ON s.id=o.session_id
    WHERE o.granted_at IS NULL AND s.payment_status='paid'`);
  for (const order of rows) await applyPayment(db, order, order.payment);

  // A development URL may be asleep or unreachable when Stripe notifies us.
  // Retry pending orders in bounded batches, without relying on a redirect.
  const pending = await db.execute<Order>(sql`
    UPDATE sandbox_access_orders SET checked_at=now() WHERE id IN (
      SELECT id FROM sandbox_access_orders
      WHERE session_id IS NOT NULL AND granted_at IS NULL AND closed_at IS NULL
      AND coalesce(checked_at, created_at) < now() - interval '2 minutes'
      ORDER BY coalesce(checked_at,created_at) LIMIT 10 FOR UPDATE SKIP LOCKED
    ) RETURNING *`);
  if (!pending.rows.length) return;
  const stripe = await getUncachableStripeClient();
  for (const order of pending.rows) {
    try {
      const session = await stripe.checkout.sessions.retrieve(
        order.session_id!,
      );
      if (session.status === "expired") {
        await db.execute(
          sql`UPDATE sandbox_access_orders SET closed_at=now() WHERE id=${order.id}`,
        );
      } else await applyPayment(db, order, session);
    } catch (e) {
      console.warn("Sandbox payment retry deferred", safeFailure(e));
    }
  }
}
export async function initCheckout() {
  if (!sandboxOrigin()) return;
  try {
    await db.execute(sql`CREATE TABLE IF NOT EXISTS sandbox_access_orders(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      price_id text NOT NULL, session_id text UNIQUE, terms_version text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),granted_at timestamptz,closed_at timestamptz)`);
    await db.execute(
      sql`ALTER TABLE sandbox_access_orders ADD COLUMN IF NOT EXISTS checked_at timestamptz`,
    );
    await db.execute(
      sql`CREATE UNIQUE INDEX IF NOT EXISTS one_open_sandbox_order ON sandbox_access_orders(user_id) WHERE granted_at IS NULL AND closed_at IS NULL`,
    );
    await syncStripe();
    await setupAgreements();
    await Promise.all([recurringPrice("month"), recurringPrice("year")]);
    setInterval(
      () =>
        checkRenewals().catch((e) =>
          console.warn("Billing poll failed", safeFailure(e)),
        ),
      30000,
    ).unref();
    await reconcile();
    ready = true;
    console.log("Stripe sandbox ready");
    setInterval(
      () =>
        reconcile().catch((e) =>
          console.warn("Sandbox reconciliation failed", safeFailure(e)),
        ),
      15000,
    ).unref();
  } catch (e) {
    console.warn("Sandbox checkout disabled", safeFailure(e));
  }
}
export function registerCheckout(app: Express) {
  const origin = sandboxOrigin();
  if (!origin) return;
  registerQuarter(app);
  const limit = createRateLimiter({
    windowMs: 60000,
    max: 25,
    keyGenerator: (r) => r.session.userId!,
    message: "Try again later",
  });
  app.post("/api/checkout", requireAuth, limit, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!ready) return res.sendStatus(503);
    if (!req.is("application/json") || req.get("origin") !== origin)
      return res.sendStatus(403);
    try {
      const user = await getCurrentUser(req);
      if (!user || user.role !== "user") return res.sendStatus(403);
      const { action, plan, terms, renew, immediate, first } = req.body ?? {};
      const pl = user.language === "pl";
      if (action === "examples")
        return res.json({
          messages: events.map((k) =>
            renderMail(
              billingMessage(
                k,
                plan === "year" ? "year" : "month",
                Math.floor(Date.now() / 1000) + 86400 * 3,
                pl,
                origin,
              ),
              pl,
            ),
          ),
        });
      if (!["status", "start", "cancel", "discard"].includes(action))
        return res.sendStatus(400);
      if (
        action === "start" &&
        (!(plan === "month" || plan === "year") ||
          terms !== termsVersion ||
          renew !== true ||
          immediate !== true)
      )
        return res.sendStatus(400);
      const result = await db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(${user.id}))`,
        );
        const [a] = (
          await tx.execute<Agreement>(
            sql`SELECT * FROM sandbox_agreements WHERE user_id=${user.id} AND closed_at IS NULL FOR UPDATE`,
          )
        ).rows;
        const until = user.subscriptionExpiresAt
          ? Math.ceil(user.subscriptionExpiresAt.getTime() / 1000)
          : 0;
        const now = Math.floor(Date.now() / 1000);
        const start = until > now ? until : 0;
        const blocked =
          user.accessKind === "vip" ||
          user.subscriptionStatus === "canceled" ||
          (!until && user.subscriptionStatus === "active");
        const state = blocked
          ? "blocked"
          : start && start - now < 2100
            ? "soon"
            : start - now > 729 * 86400
              ? "long"
              : "idle";
        let view: Record<string, unknown> = { state, first: start };
        if (a) {
          view = await syncAgreement(
            tx,
            a,
            await getUncachableStripeClient(),
            action,
          );
          if (view.state === "idle") view = { state, first: start };
        } else if (action === "start") {
          if (state !== "idle" || first !== start) return { state: "changed" };
          const interval = plan as Plan;
          const price = await recurringPrice(interval);
          const [newOrder] = (
            await tx.execute<Agreement>(
              sql`INSERT INTO sandbox_agreements(user_id,price_id,plan,terms_version,first_at,language) VALUES(${user.id},${price},${interval},${termsVersion},${start},${user.language}) RETURNING *`,
            )
          ).rows;
          const stripe = await getUncachableStripeClient();
          const back = `${origin}/settings?tab=subscription`;
          const session = await stripe.checkout.sessions.create(
            {
              mode: "subscription",
              client_reference_id: newOrder.id,
              metadata: { price },
              subscription_data: {
                metadata: { order: newOrder.id },
                // Stripe requires >= 48 h for a trial. For shorter remaining access,
                // anchor the first full invoice at expiry and never bill a prorated stub.
                ...(start
                  ? start - now >= 49 * 3600
                    ? { trial_end: start }
                    : {
                        billing_cycle_anchor: start,
                        proration_behavior: "none" as const,
                      }
                  : {}),
              },
              line_items: [{ price, quantity: 1 }],
              allowed_payment_method_types: ["card"],
              locale: pl ? "pl" : "en",
              adaptive_pricing: { enabled: false },
              expires_at: now + 2000,
              success_url: `${back}&billing=return`,
              cancel_url: `${back}&billing=back`,
            },
            { idempotencyKey: `pastry-${newOrder.id}` },
          );
          if (
            session.livemode ||
            !session.url ||
            session.currency !== "pln" ||
            session.amount_total !== (start ? 0 : plans[interval] * 100)
          )
            throw Error("Unexpected checkout amount");
          await tx.execute(
            sql`UPDATE sandbox_agreements SET session_id=${session.id} WHERE id=${newOrder.id}`,
          );
          view = {
            state: "open",
            plan: interval,
            first: start,
            url: session.url,
          };
        }
        const history = await tx.execute<{ mail: Mail }>(
          sql`SELECT m.mail FROM sandbox_billing_mail m JOIN sandbox_agreements a ON a.id=m.agreement_id WHERE a.user_id=${user.id} ORDER BY m.created_at DESC LIMIT 12`,
        );
        return {
          ...view,
          messages: history.rows.map((r) => renderMail(r.mail, pl)),
        };
      });
      res.json(result);
    } catch (e) {
      console.warn("Sandbox checkout failed", safeFailure(e));
      res.sendStatus(502);
    }
  });
}
