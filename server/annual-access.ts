import { sql } from "drizzle-orm";
import type { db } from "./db";
// Historical one-off checkouts retain their original amount.
const legacyAmount = 59900;
import type Stripe from "stripe";

export type Order = {
  id: string;
  user_id: string;
  price_id: string;
  session_id: string | null;
  granted_at: Date | null;
};
export function matchesPayment(
  order: Order,
  s: Pick<
    Stripe.Checkout.Session,
    | "id"
    | "payment_status"
    | "status"
    | "mode"
    | "currency"
    | "amount_total"
    | "livemode"
    | "client_reference_id"
    | "metadata"
  >,
) {
  return (
    s.id === order.session_id &&
    s.livemode === false &&
    s.mode === "payment" &&
    s.status === "complete" &&
    s.payment_status === "paid" &&
    s.currency === "pln" &&
    s.amount_total === legacyAmount &&
    s.client_reference_id === order.id &&
    s.metadata?.price === order.price_id
  );
}

// Only a server-created checkout for this order can activate access. The two
// updates commit together, even if the browser and background worker race.
export async function applyPayment(
  database: Pick<typeof db, "execute">,
  order: Order,
  payment: Parameters<typeof matchesPayment>[1],
) {
  if (!matchesPayment(order, payment)) return false;
  const result = await database.execute(sql`
    WITH claimed AS (
      UPDATE sandbox_access_orders SET granted_at=now()
      WHERE id=${order.id} AND session_id=${order.session_id} AND user_id=${order.user_id}
        AND price_id=${order.price_id} AND granted_at IS NULL
        AND EXISTS (SELECT 1 FROM users WHERE id=${order.user_id} AND role='user' AND access_kind<>'vip' AND subscription_status<>'canceled')
      RETURNING user_id
    )
    UPDATE users SET subscription_status='active',access_kind='paid',
      converted_at=COALESCE(converted_at,now()),
      subscription_expires_at=greatest(subscription_expires_at,now() AT TIME ZONE 'UTC') + interval '1 year'
    FROM claimed WHERE users.id=claimed.user_id RETURNING users.id`);
  return result.rows.length === 1;
}
