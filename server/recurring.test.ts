import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "drizzle-orm";
import type Stripe from "stripe";
import { evaluate, syncAgreement, type Agreement } from "./recurring";
import { db, pool } from "./db";
import { rate, plans, type Plan } from "@shared/subscription";
import { termsVersion } from "@shared/legal";
import { billingMessage, events } from "./billing-messages";
import { terms } from "@shared/terms";
const first = 1924992000;
function example(plan: Plan) {
  const a: Agreement = {
    id: "order",
    user_id: "test",
    session_id: "session",
    subscription_id: "subscription",
    plan,
    price_id: "price",
    terms_version: termsVersion,
    language: "pl",
    first_at: first,
  };
  const amount = plans[plan] * 100;
  const end = first + (plan === "year" ? 365 : 31) * 86400;
  const s = {
    id: a.subscription_id,
    livemode: false,
    metadata: { order: "order" },
    items: {
      data: [
        {
          quantity: 1,
          current_period_start: first,
          current_period_end: end,
          price: {
            id: "price",
            unit_amount: amount,
            currency: "pln",
            recurring: { interval: plan, interval_count: 1 },
          },
        },
      ],
    },
    status: "active",
    latest_invoice: {
      id: "inv",
      amount_paid: amount,
      currency: "pln",
      status: "paid",
      livemode: false,
      lines: { data: [{ period: { end }, amount }] },
    },
  } as unknown as Stripe.Subscription;
  return { a, s, end };
}
for (const plan of ["month", "year"] as const) {
  test(`subscription ${plan}: scheduled, paid, reminder, failure, cancel and renewal`, () => {
    const { a, s, end } = example(plan);
    assert.equal(plans[plan], plan === "month" ? 79 : 690);
    assert.deepEqual(evaluate(a, s, first).notices, [["paid", "inv"]]);
    assert.equal(evaluate(a, s, end - 100).notices.at(-1)?.[0], "reminder");
    assert.equal(
      evaluate(
        a,
        { ...s, status: "trialing", trial_end: first },
        first - 8 * 86400,
      ).notices[0][0],
      "scheduled",
    );
    assert.equal(
      evaluate(a, { ...s, status: "past_due" }).notices[0][0],
      "failed",
    );
    assert.equal(
      evaluate(a, { ...s, cancel_at_period_end: true }, end - 1).notices.at(
        -1,
      )?.[0],
      "stopped",
    );
    assert.deepEqual(evaluate(a, { ...s, status: "canceled" }).notices, [
      ["ended", "subscription"],
    ]);
    assert.throws(() => evaluate(a, { ...s, livemode: true }));
    assert.throws(() => evaluate({ ...a, id: "other" }, s));
    assert.throws(() =>
      evaluate({ ...a, plan: plan === "month" ? "year" : "month" }, s),
    );
    s.items.data[0].current_period_start += 28 * 86400;
    assert.equal(evaluate(a, s).notices[0][0], "renewed");
    (s.latest_invoice as Stripe.Invoice).amount_paid = 1;
    assert.equal(evaluate(a, s).paid, false);
  });
  test(`both languages: ${plan} consent and notices`, () => {
    for (const pl of [true, false]) {
      for (const kind of events) {
        const m = billingMessage(kind, plan, first, pl, "https://example.org");
        assert.ok(m.lines.join("").includes(rate(plan, pl)));
        assert.ok(m.subject.startsWith("[TEST]"));
      }
      const text = JSON.stringify(terms(pl, "Test"));
      assert.match(text, /690/);
      assert.match(text, /79/);
      assert.doesNotMatch(text, /599/);
    }
  });
}
test("sandbox replay does not extend twice or send duplicate receipts", async (t) => {
  t.after(() => pool.end());
  const { a, s, end } = example("month");
  const api = {
    subscriptions: { retrieve: async () => s },
  } as unknown as Stripe;
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`CREATE TEMP TABLE users(LIKE public.users INCLUDING DEFAULTS) ON COMMIT DROP`,
    );
    await tx.execute(
      sql`CREATE TEMP TABLE sandbox_billing_mail(event_key text primary key,agreement_id text,kind text,mail jsonb) ON COMMIT DROP`,
    );
    await tx.execute(
      sql`CREATE TEMP TABLE sandbox_agreements(id text,subscription_id text,checked_at timestamptz) ON COMMIT DROP`,
    );
    await tx.execute(
      sql`INSERT INTO users(id,username,password,subscription_status) VALUES ('test','test','-','expired')`,
    );
    await tx.execute(sql`INSERT INTO sandbox_agreements(id) VALUES('order')`);
    for (let i = 0; i < 2; i++) await syncAgreement(tx, a, api, "status");
    assert.equal(
      (
        await tx.execute(
          sql`SELECT * FROM sandbox_billing_mail WHERE kind='paid'`,
        )
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await tx.execute(
          sql`SELECT * FROM users WHERE subscription_status='active' AND subscription_expires_at=(to_timestamp(${end}) at time zone 'UTC')`,
        )
      ).rows.length,
      1,
    );
  });
});
