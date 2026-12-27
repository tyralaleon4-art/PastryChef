import Stripe from "stripe";
import { StripeSync, runMigrations } from "stripe-replit-sync";
import { ReplitConnectors } from "@replit/connectors-sdk";

// Never let a sandbox transaction grant access on a published deployment.
export function sandboxOrigin() {
  const host = process.env.REPLIT_DEV_DOMAIN;
  if (
    process.env.NODE_ENV !== "development" ||
    !host ||
    process.env.REPLIT_DEPLOYMENT
  )
    return null;
  return `https://${host}`;
}

async function credentials() {
  const host = process.env.REPLIT_CONNECTORS_HOSTNAME;
  if (!sandboxOrigin() || !host) throw new Error("Stripe sandbox unavailable");
  const headers = await new ReplitConnectors().getProxyHeaders("stripe");
  const response = await fetch(
    `https://${host}/api/v2/connection?include_secrets=true&connector_names=stripe`,
    {
      headers,
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok)
    throw new Error(`Stripe connection failed (${response.status})`);
  const settings = (await response.json()).items?.[0]?.settings;
  const key = settings?.secret ?? settings?.secret_key;
  if (!/^([sr]k)_test_/.test(key)) throw new Error("Test connection required");
  return { key, webhook: settings.webhook_secret };
}
export async function getUncachableStripeClient() {
  return new Stripe((await credentials()).key, {
    timeout: 12000,
    maxNetworkRetries: 1,
  });
}
export async function getStripeSync() {
  const { key, webhook } = await credentials();
  return new StripeSync({
    poolConfig: {
      connectionString: process.env.DATABASE_URL,
      max: 4,
      idleTimeoutMillis: 3000,
    },
    stripeSecretKey: key,
    stripeWebhookSecret: webhook || "",
  });
}
export async function syncStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  const origin = sandboxOrigin();
  if (!databaseUrl || !origin) throw new Error("Sandbox only");
  await runMigrations({ databaseUrl });
  const sync = await getStripeSync();
  await sync.findOrCreateManagedWebhook(`${origin}/api/stripe/webhook`);
  await sync.syncBackfill({ object: "all" });
}
export function safeFailure(error: unknown) {
  const e = error as { code?: string; name?: string; statusCode?: number };
  return [e.name, e.code, e.statusCode].filter(Boolean).join(" ");
}
