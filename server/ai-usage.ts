import { createHash, randomUUID } from "node:crypto";
import type { Express, Response } from "express";
import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  caps,
  defaults,
  period,
  type Kind,
  type Usage,
} from "@shared/ai-usage";
import { accessExpired } from "@shared/subscription";
import { db } from "./db";
import { requireAuth, requireAdmin } from "./auth";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Result = {
  model?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    prompt_tokens_details?: { cached_tokens?: number };
  } | null;
};
// USD / 1M standard input, cached input, output. OpenAI, 2026-12-26:
// https://developers.openai.com/api/docs/pricing/ and /api/docs/models/{gpt-4o-mini,gpt-5.1}
export function meter({ model, usage }: Result) {
  const input = usage?.prompt_tokens,
    output = usage?.completion_tokens,
    cached = usage?.prompt_tokens_details?.cached_tokens ?? 0;
  const rates: Record<string, number[]> = {
    "gpt-6-luna": (input ?? 0) > 272000 ? [0.2, 0.02, 0.75] : [0.1, 0.01, 0.5],
    "gpt-4o-mini": [0.15, 0.075, 0.6],
    "gpt-5.1": [1.25, 0.125, 10],
  };
  const rate = rates[model?.replace(/-\d{4}-\d\d-\d\d$/, "") ?? ""];
  if (
    input == null ||
    output == null ||
    input < cached ||
    cached < 0 ||
    output < 0 ||
    input + output === 0
  )
    return { model };
  return {
    model,
    input,
    output,
    cached,
    usd: rate
      ? ((input - cached) * rate[0] + cached * rate[1] + output * rate[2]) / 1e6
      : undefined,
  };
}
export class AiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export function aiError(res: Response, e: unknown) {
  if (!(e instanceof AiError) || res.headersSent) return false;
  res.status(e.status).json({ code: e.code });
  return true;
}
async function account(tx: Tx, id: string, managing = false) {
  const {
    rows: [user],
  } = await tx.execute(
    sql`SELECT role,subscription_status AS "subscriptionStatus",subscription_expires_at AS "subscriptionExpiresAt" FROM users WHERE id=${id} FOR UPDATE`,
  );
  if (!user || user.role === "demo") throw new AiError(403, "AI_DISABLED");
  if (!managing && accessExpired(user as Parameters<typeof accessExpired>[0]))
    throw new AiError(402, "SUBSCRIPTION_EXPIRED");
  const plan =
    user.role !== "admin" && user.subscriptionStatus === "trial"
      ? "trial"
      : "active";
  const { key, renew } = period(plan === "trial");
  const {
    rows: [custom],
  } = await tx.execute(
    sql`SELECT limits FROM ai_limits WHERE user_id=${id} AND plan=${plan}`,
  );
  const limits = custom ? caps.parse(custom.limits) : defaults[plan];
  return {
    key,
    plan,
    renew,
    trialEnd:
      plan === "trial" && user.subscriptionExpiresAt
        ? new Date(String(user.subscriptionExpiresAt)).toISOString()
        : null,
    custom: !!custom,
    limits,
  } as const;
}
const fresh = sql`started > clock_timestamp()-interval '5 minutes'`;
async function summary(tx: Tx, id: string, admin: boolean) {
  const { key, ...config } = await account(tx, id, admin);
  const empty = { recipe: 0, invoice: 0, ingredient: 0, chat: 0 };
  const result: Usage = {
    ...config,
    used: { ...empty },
    pending: { ...empty },
  };
  const rows = await tx.execute(
    sql`SELECT kind,count(*) filter(where status='done') as used,count(*) filter(where status='pending' AND ${fresh}) as pending,sum(usd) as cost,sum(input+output) as tokens,count(*) filter(where status!='pending' AND usd is null) as unknown FROM ai_events WHERE user_id=${id} AND period=${key} GROUP BY kind`,
  );
  let unknown = 0,
    cost = 0,
    tokens = 0;
  for (const row of rows.rows) {
    const k = row.kind as Kind;
    result.used[k] = Number(row.used);
    result.pending[k] = Number(row.pending);
    unknown += Number(row.unknown);
    cost += Number(row.cost);
    tokens += Number(row.tokens);
  }
  if (admin)
    Object.assign(result, {
      usd: unknown ? null : cost,
      knownUsd: cost,
      tokens,
      unpriced: unknown,
    });
  return result;
}
// Only an opaque fingerprint survives. Keep successful JSON responses in bounded
// process memory briefly for network retries; never persist images or responses.
const replay = new Map<string, { until: number; value: unknown }>();
export async function runAI<T>(
  id: string,
  kind: Kind,
  input: Buffer | string,
  work: (track: (r: Result) => void) => Promise<T>,
  save?: (tx: Tx, value: T) => Promise<void>,
  retryKey?: string,
) {
  const hash = createHash("sha256")
    .update(id)
    .update(kind)
    .update(input)
    .digest("hex");
  const requestKey = retryKey
    ? createHash("sha256").update(retryKey).digest("hex")
    : null;
  const ticket = randomUUID();
  const previous = await db.transaction(async (tx) => {
    const { key, limits } = await account(tx, id);
    const {
      rows: [state],
    } = await tx.execute(
      sql`SELECT count(*) filter(where period=${key}) as n,
        max(id) filter(where fingerprint=${hash} AND (${fresh} OR request_key=${requestKey})) as duplicate,
        bool_or(request_key=${requestKey} AND fingerprint<>${hash}) as conflict
        FROM ai_events WHERE user_id=${id} AND kind=${kind} AND (period=${key} OR ${fresh} OR request_key=${requestKey})
        AND (status='done' OR (status='pending' AND ${fresh}))`,
    );
    if (state.conflict) throw new AiError(409, "AI_CONFLICT");
    if (state.duplicate) return String(state.duplicate);
    if (Number(state.n) >= limits[kind]) throw new AiError(429, "AI_LIMIT");
    await tx.execute(
      sql`INSERT INTO ai_events(id,user_id,period,kind,fingerprint,request_key,status) VALUES(${ticket},${id},${key},${kind},${hash},${requestKey},'pending')`,
    );
  });
  if (previous) {
    const hit = replay.get(previous);
    if (hit && hit.until > Date.now()) return hit.value as T;
    throw new AiError(409, "AI_DUPLICATE");
  }
  let data: ReturnType<typeof meter> = { model: undefined };
  const settle = async (success: boolean, value?: T) =>
    db.transaction(async (tx) => {
      const result = await tx.execute(
        sql`UPDATE ai_events SET status=${success ? "done" : "failed"},model=${data.model ?? null},input=${data.input ?? null},output=${data.output ?? null},cached=${data.cached ?? null},usd=${data.usd ?? null} WHERE id=${ticket} AND status='pending' AND ${fresh} RETURNING id`,
      );
      if (!result.rows.length) throw new AiError(409, "AI_EXPIRED");
      if (success && save) await save(tx, value!);
    });
  try {
    const value = await work((r) => {
      data = meter(r);
    });
    await settle(true, value);
    if (kind !== "chat" && !save) {
      if (replay.size >= 100) replay.delete(replay.keys().next().value!);
      replay.set(ticket, { until: Date.now() + 300000, value });
      setTimeout(() => replay.delete(ticket), 300000).unref();
    }
    return value;
  } catch (e) {
    await settle(false);
    throw e;
  }
}
export function registerUsage(app: Express) {
  const change = z
    .object({ plan: z.enum(["trial", "active"]), limits: caps.nullable() })
    .strict();
  for (const admin of [false, true]) {
    const path = admin ? "/api/admin/ai-usage/:userId" : "/api/ai/usage";
    app.get(
      path,
      admin ? requireAdmin : requireAuth,
      async (req, res, next) => {
        try {
          const id = admin ? req.params.userId : req.session.userId!;
          res
            .set("Cache-Control", "private, no-store")
            .json(await db.transaction((tx) => summary(tx, id, admin)));
        } catch (e) {
          if (!aiError(res, e)) next(e);
        }
      },
    );
    if (admin)
      app.put(path, requireAdmin, async (req, res, next) => {
        const body = change.safeParse(req.body);
        if (!body.success) return res.sendStatus(400);
        const id = req.params.userId;
        const { plan, limits } = body.data;
        try {
          res.json(
            await db.transaction(async (tx) => {
              if ((await account(tx, id, true)).plan !== plan)
                throw new AiError(409, "PLAN_CHANGED");
              if (limits)
                await tx.execute(
                  sql`INSERT INTO ai_limits(user_id,plan,limits) VALUES(${id},${plan},${JSON.stringify(limits)}::jsonb) ON CONFLICT(user_id,plan) DO UPDATE SET limits=excluded.limits`,
                );
              else
                await tx.execute(
                  sql`DELETE FROM ai_limits WHERE user_id=${id} AND plan=${plan}`,
                );
              return summary(tx, id, true);
            }),
          );
        } catch (e) {
          if (!aiError(res, e)) next(e);
        }
      });
  }
}
