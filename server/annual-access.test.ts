import { test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { db, pool } from "./db";
import { applyPayment, matchesPayment } from "./annual-access";
import { annualPlan } from "@shared/subscription";

const order = {
  id: "order",
  session_id: "session",
  user_id: "buyer",
  price_id: "price",
  granted_at: null,
};
const payment = {
  id: "session",
  payment_status: "paid",
  status: "complete",
  mode: "payment",
  currency: "pln",
  amount_total: 59900,
  livemode: false,
  client_reference_id: "order",
  metadata: { price: "price" },
} as const;
test("Only the expected completed sandbox payment qualifies", () => {
  assert.equal(annualPlan.price, 599);
  assert.equal(matchesPayment(order, payment), true);
  for (const change of [
    { id: "other" },
    { status: "expired" },
    { status: "open" },
    { payment_status: "unpaid" },
    { currency: "eur" },
    { amount_total: 49900 },
    { livemode: true },
    { mode: "subscription" },
    { client_reference_id: "unknown" },
    { metadata: null },
    { metadata: { price: "other" } },
  ] as const) {
    assert.equal(matchesPayment(order, { ...payment, ...change }), false);
  }
});

test("Preserves time left, extends expired access from now, applies exactly once per checkout", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`CREATE TEMP TABLE users (LIKE public.users INCLUDING DEFAULTS) ON COMMIT DROP`,
    );
    await tx.execute(
      sql`CREATE TEMP TABLE sandbox_access_orders(id text,user_id text,session_id text,price_id text,granted_at timestamptz) ON COMMIT DROP`,
    );
    await tx.execute(sql`INSERT INTO users (id,username,password,subscription_status,subscription_expires_at) VALUES
 ('buyer','test','-','trial','2032-02-29 11:15:00'),('second','other','-','expired','2000-01-01')`);
    await tx.execute(
      sql`INSERT INTO sandbox_access_orders VALUES('order','buyer','session','price',NULL),('renew','second','next','price',NULL)`,
    );
    assert.equal(
      await applyPayment(tx, { ...order, user_id: "second" }, payment),
      false,
    );
    assert.equal(await applyPayment(tx, order, payment), true);
    assert.equal(await applyPayment(tx, order, payment), false);
    assert.equal(
      await applyPayment(
        tx,
        { ...order, id: "renew", user_id: "second", session_id: "next" },
        { ...payment, id: "next", client_reference_id: "renew" },
      ),
      true,
    );
    const { rows } = await tx.execute(
      sql`SELECT id FROM users WHERE access_kind='paid' AND subscription_status='active' AND converted_at IS NOT NULL AND subscription_expires_at=CASE WHEN id='buyer' THEN timestamp '2033-02-28 11:15:00' ELSE (now() AT TIME ZONE 'UTC')+interval '1 year' END`,
    );
    assert.equal(rows.length, 2);
  });
});
