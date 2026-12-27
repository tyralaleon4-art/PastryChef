import type { Express } from "express";
import type Stripe from "stripe";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { annualPlan } from "@shared/subscription";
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
async function priceId() {
  const result = await db.execute<{
    id: string;
  }>(sql`SELECT p.id FROM stripe.prices p JOIN stripe.products item ON item.id=p.product
    WHERE p.active AND item.active AND p.currency='pln' AND p.unit_amount=${annualPlan.price * 100}
    AND p.lookup_key=${`pastry_pro_year_${annualPlan.price}_pln`} AND p.type='one_time' AND NOT p.livemode LIMIT 1`);
  if (!result.rows.length) throw new Error("Missing sandbox price");
  return result.rows[0].id;
}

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
      const session = await stripe.checkout.sessions.retrieve(order.session_id!);
      if (session.status === "expired") {
        await db.execute(sql`UPDATE sandbox_access_orders SET closed_at=now() WHERE id=${order.id}`);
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
    await db.execute(sql`ALTER TABLE sandbox_access_orders ADD COLUMN IF NOT EXISTS checked_at timestamptz`);
    await db.execute(
      sql`CREATE UNIQUE INDEX IF NOT EXISTS one_open_sandbox_order ON sandbox_access_orders(user_id) WHERE granted_at IS NULL AND closed_at IS NULL`,
    );
    await syncStripe();
    await priceId();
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
      if (
        !user ||
        user.role !== "user" ||
        user.accessKind === "vip" ||
        user.subscriptionStatus === "canceled" ||
        (!user.subscriptionExpiresAt && user.subscriptionStatus === "active")
      )
        return res.sendStatus(403);
      const stripe = await getUncachableStripeClient();
      const { orderId } = req.body ?? {};
      if (orderId !== undefined) {
        if (typeof orderId !== "string" || !/^[0-9a-f-]{36}$/.test(orderId))
          return res.sendStatus(400);
        const [order] = (
          await db.execute<Order>(
            sql`SELECT * FROM sandbox_access_orders WHERE id::text=${orderId} AND user_id=${user.id}`,
          )
        ).rows;
        if (!order?.session_id) return res.sendStatus(404);
        if (order.granted_at) return res.json({ state: "paid" });
        const session = await stripe.checkout.sessions.retrieve(
          order.session_id,
        );
        if (await applyPayment(db, order, session))
          return res.json({ state: "paid" });
        return res.json({
          state: session.status === "expired" ? "expired" : "pending",
        });
      }
      if (req.body?.terms !== termsVersion) return res.sendStatus(400);
      const price = await priceId();
      const [order] = (
        await db.execute<Order>(sql`INSERT INTO sandbox_access_orders(user_id,price_id,terms_version)
        VALUES(${user.id},${price},${termsVersion}) ON CONFLICT(user_id) WHERE granted_at IS NULL AND closed_at IS NULL
        DO UPDATE SET user_id=excluded.user_id RETURNING *`)
      ).rows;
      const back = `${origin}/settings?tab=subscription`;
      const session = order.session_id
        ? await stripe.checkout.sessions.retrieve(order.session_id)
        : await stripe.checkout.sessions.create(
            {
              mode: "payment",
              adaptive_pricing: { enabled: false },
              client_reference_id: order.id,
              metadata: { price },
              line_items: [{ price, quantity: 1 }],
              allowed_payment_method_types: ["card"],
              locale: "auto",
              success_url: `${back}&order=${order.id}`,
              cancel_url: `${back}&canceled=1`,
            },
            { idempotencyKey: `pastry-${order.id}` },
          );
      if (
        session.livemode ||
        order.price_id !== price ||
        session.amount_total !== annualPlan.price * 100 ||
        session.currency !== "pln"
      )
        return res.sendStatus(409);
      if (!order.session_id)
        await db.execute(
          sql`UPDATE sandbox_access_orders SET session_id=${session.id} WHERE id=${order.id} AND session_id IS NULL`,
        );
      if (session.status === "expired") {
        await db.execute(
          sql`UPDATE sandbox_access_orders SET closed_at=now() WHERE id=${order.id}`,
        );
        return res.json({ state: "expired" });
      }
      if (session.status === "complete") return res.json({ order: order.id });
      if (!session.url) return res.sendStatus(502);
      res.json({ url: session.url });
    } catch (e) {
      console.warn("Sandbox payment failed", safeFailure(e));
      res.sendStatus(502);
    }
  });
}
