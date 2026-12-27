import { splitCatalog } from "./catalog";
import { Pool } from "pg";

// Runtime compatibility for Render, including the atomic one-time private catalog split.
export async function ensureRuntimeSchema(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL must be configured");

  const isExternalDatabase = connectionString.includes("render.com")
    || connectionString.includes("railway.app")
    || !connectionString.includes("neon.tech");
  const migrationPool = new Pool({
    connectionString,
    ssl: isExternalDatabase ? { rejectUnauthorized: false } : undefined,
  });

  try {
    await migrationPool.query(`
      CREATE TABLE IF NOT EXISTS "session" (
        "sid" varchar(255) PRIMARY KEY,
        "sess" json NOT NULL,
        "expire" timestamp(6) NOT NULL
      )
    `);
    await migrationPool.query(`
      CREATE INDEX IF NOT EXISTS "IDX_session_expire"
      ON "session" ("expire")
    `);
    await migrationPool.query(`
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "access_kind" text NOT NULL DEFAULT 'standard';
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_login_at" timestamptz;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "trial_started_at" timestamptz;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "converted_at" timestamptz;
      CREATE TABLE IF NOT EXISTS access_history(id varchar PRIMARY KEY DEFAULT gen_random_uuid(),actor text NOT NULL,target text NOT NULL,prior jsonb,result jsonb,created_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE IF NOT EXISTS notices(id varchar PRIMARY KEY DEFAULT gen_random_uuid(),actor text NOT NULL,body text NOT NULL,expires_at timestamptz NOT NULL);
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email" text;
      -- Addresses saved before confirmation existed keep working (runs only once).
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='users' AND column_name='verified_email') THEN
          ALTER TABLE "users" ADD COLUMN "verified_email" text;
          UPDATE "users" SET "verified_email" = lower(trim("email")) WHERE "email" IS NOT NULL;
        END IF;
      END $$;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "subscription_status" text NOT NULL DEFAULT 'active';
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "subscription_expires_at" timestamp;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "billing_customer_id" text;
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "language" text NOT NULL DEFAULT 'pl'
    `);
    await migrationPool.query(`
      ALTER TABLE "ingredients" ALTER COLUMN "user_id" DROP NOT NULL;
      ALTER TABLE "ingredient_categories" ALTER COLUMN "user_id" DROP NOT NULL;

      ALTER TABLE "ingredients"
        DROP CONSTRAINT IF EXISTS "ingredients_user_id_fkey";
      ALTER TABLE "ingredient_categories"
        DROP CONSTRAINT IF EXISTS "ingredient_categories_user_id_fkey";

      ALTER TABLE "ingredients"
        ADD CONSTRAINT "ingredients_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;
      ALTER TABLE "ingredient_categories"
        ADD CONSTRAINT "ingredient_categories_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL;
    `);
    await migrationPool.query(`
      ALTER TABLE "conversations"
        ADD COLUMN IF NOT EXISTS "user_id" varchar REFERENCES "users"("id") ON DELETE CASCADE;
    `);
    await migrationPool.query(`
      CREATE TABLE IF NOT EXISTS "recipe_subrecipes" (
        "id" varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        "parent_recipe_id" varchar NOT NULL REFERENCES "recipes"("id") ON DELETE CASCADE,
        "child_recipe_id" varchar NOT NULL REFERENCES "recipes"("id") ON DELETE CASCADE,
        "quantity" numeric(10, 3) NOT NULL,
        "unit" text NOT NULL DEFAULT 'g'
      );
    `);
    await migrationPool.query(`ALTER TABLE recipes ADD COLUMN IF NOT EXISTS servings integer`);
    await migrationPool.query(`
      CREATE TABLE IF NOT EXISTS password_resets(token_hash text PRIMARY KEY,user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,fingerprint text NOT NULL,expires_at timestamptz NOT NULL);
      CREATE TABLE IF NOT EXISTS mail_log(key text PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS setup_flags(user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,flag text NOT NULL,PRIMARY KEY(user_id,flag));
      CREATE TABLE IF NOT EXISTS studios(user_id varchar PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,settings jsonb NOT NULL);
      CREATE TABLE IF NOT EXISTS ai_limits (user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE, plan text NOT NULL, limits jsonb NOT NULL, PRIMARY KEY(user_id,plan));
      CREATE TABLE IF NOT EXISTS ai_events (id varchar PRIMARY KEY,user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        period text NOT NULL,kind text NOT NULL,fingerprint text NOT NULL,status text NOT NULL,started timestamptz NOT NULL DEFAULT now(),
        model text,input integer,cached integer,output integer,usd numeric(16,9));
      ALTER TABLE ai_events ADD COLUMN IF NOT EXISTS request_key text;
      CREATE INDEX IF NOT EXISTS ai_usage_owner ON ai_events(user_id,period,kind);
      CREATE INDEX IF NOT EXISTS ai_retry ON ai_events(user_id,kind,fingerprint);
    `);
    // Only Render's external database needs this compatibility step. Managed
    // databases receive the Drizzle schema separately.
    const host = new URL(connectionString).hostname;
    if (host.endsWith(".render.com") || (process.env.RENDER === "true" && host.startsWith("dpg-"))) {
      await migrationPool.query(`
        CREATE TABLE IF NOT EXISTS invoice_commits (user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE, request_id varchar NOT NULL, fingerprint text NOT NULL, PRIMARY KEY(user_id,request_id));
        CREATE TABLE IF NOT EXISTS subscription_requests (
          user_id varchar PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          request_id varchar NOT NULL DEFAULT gen_random_uuid(), message text NOT NULL,
          reply text, created_at timestamptz NOT NULL DEFAULT now()
        );
        ALTER TABLE recipes ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
        CREATE TABLE IF NOT EXISTS recipe_drafts (
          user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          draft_key text NOT NULL,
          content jsonb NOT NULL,
          updated_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY (user_id, draft_key)
        );
      `);
    }
    await migrationPool.query(`
      ALTER TABLE "recipes" ADD COLUMN IF NOT EXISTS "public_share_token" text;
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_recipes_public_share_token" ON "recipes" ("public_share_token");
      CREATE INDEX IF NOT EXISTS "idx_recipes_user_id" ON "recipes" ("user_id");
      CREATE INDEX IF NOT EXISTS "idx_recipes_category_id" ON "recipes" ("category_id");
      CREATE INDEX IF NOT EXISTS "idx_recipe_ingredients_recipe_id" ON "recipe_ingredients" ("recipe_id");
      CREATE INDEX IF NOT EXISTS "idx_recipe_ingredients_ingredient_id" ON "recipe_ingredients" ("ingredient_id");
      CREATE INDEX IF NOT EXISTS "idx_recipe_subrecipes_parent_id" ON "recipe_subrecipes" ("parent_recipe_id");
      CREATE INDEX IF NOT EXISTS "idx_recipe_subrecipes_child_id" ON "recipe_subrecipes" ("child_recipe_id");
      CREATE INDEX IF NOT EXISTS "idx_inventory_logs_user_id" ON "inventory_logs" ("user_id");
      CREATE INDEX IF NOT EXISTS "idx_inventory_logs_ingredient_id" ON "inventory_logs" ("ingredient_id");
      CREATE INDEX IF NOT EXISTS "idx_production_plans_user_id" ON "production_plans" ("user_id");
      CREATE INDEX IF NOT EXISTS "idx_production_plan_recipes_plan_id" ON "production_plan_recipes" ("plan_id");
      CREATE INDEX IF NOT EXISTS "idx_production_plan_recipes_recipe_id" ON "production_plan_recipes" ("recipe_id");
      CREATE INDEX IF NOT EXISTS "idx_conversations_user_id" ON "conversations" ("user_id");
    `);
    await migrationPool.query(`CREATE TABLE IF NOT EXISTS catalog_starter (
      id integer PRIMARY KEY, categories jsonb NOT NULL, ingredients jsonb NOT NULL
    )`);
    await migrationPool.query(`
      CREATE INDEX IF NOT EXISTS idx_ingredients_owner ON ingredients(user_id);
      CREATE INDEX IF NOT EXISTS idx_ingredient_categories_owner ON ingredient_categories(user_id);
    `);
    await migrationPool.query(`CREATE TABLE IF NOT EXISTS starter_kit(id integer PRIMARY KEY,version integer NOT NULL,document jsonb NOT NULL);
      CREATE TABLE IF NOT EXISTS starter_copies(user_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,source text NOT NULL,local_id varchar NOT NULL,PRIMARY KEY(user_id,source))`);
    const client = await migrationPool.connect();
    try { await splitCatalog(client); } finally { client.release(); }
    console.log("[schema] Runtime schema is ready");
  } finally {
    await migrationPool.end();
  }
}