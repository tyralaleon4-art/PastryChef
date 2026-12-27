import type Stripe from "stripe";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { plans, type Plan } from "@shared/subscription";
import { billingMessage, type EventKind } from "./billing-messages";
import {
  getUncachableStripeClient,
  sandboxOrigin,
  safeFailure,
} from "./stripeClient";

export type Agreement = {
  id: string;
  user_id: string;
  plan: Plan;
  price_id: string;
  session_id: string | null;
  subscription_id: string | null;
  first_at: number;
  terms_version: string;
  language: string;
};
export async function setupAgreements() {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS sandbox_agreements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id varchar NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 plan text NOT NULL CHECK(plan IN ('month','year')),price_id text NOT NULL,session_id text UNIQUE,subscription_id text UNIQUE,
 first_at integer NOT NULL,terms_version text NOT NULL,language text NOT NULL,accepted_at timestamptz NOT NULL DEFAULT now(),
 checked_at timestamptz,closed_at timestamptz)`);
  await db.execute(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS one_agreement_per_user ON sandbox_agreements(user_id) WHERE closed_at IS NULL`,
  );
  await db.execute(sql`CREATE TABLE IF NOT EXISTS sandbox_billing_mail(
 event_key text PRIMARY KEY,agreement_id uuid NOT NULL REFERENCES sandbox_agreements(id) ON DELETE CASCADE,
 kind text NOT NULL, mail jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now())`);
}
export async function recurringPrice(plan: Plan) {
  const r = await db.execute<{
    id: string;
  }>(sql`SELECT p.id FROM stripe.prices p JOIN stripe.products item ON item.id=p.product
 WHERE p.active AND item.active AND p.currency='pln' AND p.unit_amount=${plans[plan] * 100} AND NOT p.livemode
 AND p.lookup_key=${`pastry_pro_recurring_${plan}_${plans[plan]}_pln`} AND p.type='recurring' AND p.recurring->>'interval'=${plan} AND p.recurring->>'interval_count'='1' LIMIT 1`);
  if (!r.rows.length) throw Error("Missing sandbox price");
  return r.rows[0].id;
}
export function evaluate(
  a: Agreement,
  sub: Stripe.Subscription,
  now = Math.floor(Date.now() / 1000),
) {
  const item = sub.items.data[0];
  if (
    sub.livemode ||
    sub.metadata.order !== a.id ||
    sub.items.data.length !== 1 ||
    item.price.id !== a.price_id ||
    item.quantity !== 1 ||
    item.price.currency !== "pln" ||
    item.price.unit_amount !== plans[a.plan] * 100 ||
    item.price.recurring?.interval !== a.plan ||
    item.price.recurring.interval_count !== 1
  )
    throw Error("Unmatched subscription");
  const invoice =
    typeof sub.latest_invoice === "object" ? sub.latest_invoice : null;
  const end = item.current_period_end;
  const paid =
    sub.status === "active" &&
    invoice?.status === "paid" &&
    invoice.amount_paid === plans[a.plan] * 100 &&
    invoice.currency === "pln" &&
    invoice.livemode === false &&
    invoice.lines.data.some(
      (l) => l.period.end === end && l.amount === invoice.amount_paid,
    );
  const scheduled =
    a.first_at > 0 &&
    ((sub.status === "trialing" && sub.trial_end === a.first_at) ||
      (sub.status === "active" &&
        sub.billing_cycle_anchor === a.first_at &&
        end === a.first_at &&
        !paid &&
        now < end));
  const ended = ["canceled", "incomplete_expired"].includes(sub.status);
  const failed = ["past_due", "unpaid", "incomplete", "paused"].includes(
    sub.status,
  );
  const stopped = sub.cancel_at_period_end || !!sub.cancel_at;
  const notices: Array<[EventKind, string]> = [];
  if (ended) notices.push(["ended", sub.id]);
  else {
    if (scheduled) notices.push(["scheduled", sub.id]);
    if (paid)
      notices.push([
        (item.current_period_start > a.first_at + 60 && a.first_at > 0) ||
        (!a.first_at && invoice.billing_reason === "subscription_cycle")
          ? "renewed"
          : "paid",
        invoice.id,
      ]);
    if (failed) notices.push(["failed", invoice?.id ?? sub.id]);
    if (stopped) notices.push(["stopped", String(end)]);
    else if (
      (paid || scheduled) &&
      end > now &&
      end - now <= (a.plan === "year" ? 7 : 3) * 86400
    )
      notices.push(["reminder", String(end)]);
  }
  return {
    paid,
    scheduled,
    ended,
    stopped,
    failed,
    end,
    notices,
    invoice: failed ? invoice?.hosted_invoice_url : null,
  };
}
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function syncAgreement(
  tx: Tx,
  a: Agreement,
  stripe: Stripe,
  action: string,
) {
  const close = () =>
    tx.execute(
      sql`UPDATE sandbox_agreements SET closed_at=now() WHERE id=${a.id}`,
    );
  let subId = a.subscription_id;
  if (!subId) {
    if (!a.session_id) return { state: "preparing" };
    const s = await stripe.checkout.sessions.retrieve(a.session_id);
    if (
      s.livemode ||
      s.client_reference_id !== a.id ||
      s.mode !== "subscription" ||
      s.metadata?.price !== a.price_id
    )
      throw Error("Unmatched session");
    if (
      s.status === "expired" ||
      (s.status === "open" && action === "discard")
    ) {
      if (s.status === "open") await stripe.checkout.sessions.expire(s.id);
      await close();
      return { state: "idle" };
    }
    if (s.status !== "complete" || typeof s.subscription !== "string")
      return { state: "open", plan: a.plan, first: a.first_at, url: s.url };
    subId = s.subscription;
  }
  let sub = await stripe.subscriptions.retrieve(subId, {
    expand: ["latest_invoice"],
  });
  let info = evaluate(a, sub);
  if (action === "cancel" && !info.ended && !info.stopped) {
    sub = await stripe.subscriptions.update(
      sub.id,
      { cancel_at_period_end: true, expand: ["latest_invoice"] },
      { idempotencyKey: `stop-${a.id}` },
    );
    info = evaluate(a, sub);
  }
  await tx.execute(
    sql`UPDATE sandbox_agreements SET subscription_id=${subId},checked_at=now() WHERE id=${a.id}`,
  );
  for (const [kind, key] of info.notices) {
    const message = billingMessage(
      kind,
      a.plan,
      info.end,
      a.language === "pl",
      sandboxOrigin()!,
    );
    // Sandbox outbox only: never deliver a simulated invoice to a customer.
    const saved = await tx.execute(
      sql`INSERT INTO sandbox_billing_mail(event_key,agreement_id,kind,mail) VALUES(${`${a.id}:${kind}:${key}`},${a.id},${kind},${JSON.stringify(message)}::jsonb) ON CONFLICT DO NOTHING RETURNING event_key`,
    );
    if (saved.rows.length && (kind === "paid" || kind === "renewed")) {
      await tx.execute(sql`UPDATE users SET subscription_status='active',access_kind='paid',converted_at=coalesce(converted_at,now()),
 subscription_expires_at=greatest(subscription_expires_at,to_timestamp(${info.end}) AT TIME ZONE 'UTC') WHERE id=${a.user_id} AND role='user' AND access_kind<>'vip' AND subscription_status<>'canceled'`);
    }
  }
  if (info.ended) {
    await close();
    return { state: "ended" };
  }
  return {
    state: info.failed
      ? "failed"
      : info.stopped
        ? "stopped"
        : info.paid
          ? "paid"
          : info.scheduled
            ? "scheduled"
            : "pending",
    stopped: info.stopped,
    plan: a.plan,
    end: info.end,
    invoice: info.invoice,
  };
}
let working = false;
export async function checkRenewals() {
  if (working || !sandboxOrigin()) return;
  working = true;
  try {
    const pending = await db.execute<{ id: string }>(
      sql`SELECT id FROM sandbox_agreements WHERE closed_at IS NULL AND session_id IS NOT NULL AND (checked_at IS NULL OR checked_at<now()-interval '1 minute') ORDER BY checked_at NULLS FIRST LIMIT 15`,
    );
    if (!pending.rows.length) return;
    const stripe = await getUncachableStripeClient();
    for (const { id } of pending.rows)
      try {
        await db.transaction(async (tx) => {
          const [a] = (
            await tx.execute<Agreement>(
              sql`SELECT * FROM sandbox_agreements WHERE id=${id} AND closed_at IS NULL FOR UPDATE SKIP LOCKED`,
            )
          ).rows;
          if (a) {
            await syncAgreement(tx, a, stripe, "status");
            await tx.execute(
              sql`UPDATE sandbox_agreements SET checked_at=now() WHERE id=${id}`,
            );
          }
        });
      } catch (e) {
        console.warn("Subscription check failed", safeFailure(e));
      }
  } finally {
    working = false;
  }
}
