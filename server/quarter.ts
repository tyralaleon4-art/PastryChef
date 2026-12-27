import type { Express } from "express";
import { db } from "./db";
import { sql } from "drizzle-orm";
import { requireAuth, requireAdmin } from "./auth";

export function registerQuarter(app: Express) {
  app.get(
    "/api/billing/quarter",
    requireAuth,
    requireAdmin,
    async (_req, res) => {
      try {
        const [row] = (
          await db.execute<{
            total: number;
            year: number;
            quarter: number;
          }>(sql`
 WITH now_pl AS (SELECT now() AT TIME ZONE 'Europe/Warsaw' AS today),
 paid AS (SELECT DISTINCT i.id,i.amount_paid,to_timestamp((i._raw_data->'status_transitions'->>'paid_at')::bigint) AT TIME ZONE 'Europe/Warsaw' AS paid_at
 FROM stripe.invoices i JOIN sandbox_agreements a ON a.subscription_id=coalesce(i._raw_data->'parent'->'subscription_details'->>'subscription',i._raw_data->>'subscription')
 WHERE i.status='paid' AND i.currency='pln' AND NOT i.livemode)
 SELECT extract(year FROM today)::int AS year,extract(quarter FROM today)::int AS quarter,
 (SELECT coalesce(sum(amount_paid),0)::int FROM paid WHERE date_trunc('quarter',paid_at)=date_trunc('quarter',today)) AS total FROM now_pl`)
        ).rows;
        res
          .set("Cache-Control", "no-store")
          .json({
            ...row,
            limit:
              row.year === 2026 ? 1081350 : row.year === 2027 ? 1113750 : null,
          });
      } catch {
        res.sendStatus(503);
      }
    },
  );
}
