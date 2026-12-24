import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { pool } from "./db";
import { registerIngredientMergeRoutes } from "./ingredient-merge";

test("name-based batch keeps newest metadata and every recipe row in isolated temporary tables", async () => {
  // A dedicated connection shadows catalog tables with session-local temporary
  // tables. The real catalog is never read or written by the tested endpoints.
  const client = await pool.connect();
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  let server: ReturnType<ReturnType<typeof express>["listen"]> | undefined;
  try {
    await client.query(`
      CREATE TEMP TABLE ingredients (LIKE public.ingredients INCLUDING DEFAULTS);
      ALTER TABLE pg_temp.ingredients ADD PRIMARY KEY (id);
      CREATE TEMP TABLE recipe_ingredients (
        id varchar PRIMARY KEY, ingredient_id varchar NOT NULL REFERENCES pg_temp.ingredients(id),
        quantity numeric(10,3), unit text, notes text
      );
      CREATE TEMP TABLE inventory_logs (
        id varchar PRIMARY KEY, ingredient_id varchar NOT NULL REFERENCES pg_temp.ingredients(id),
        quantity numeric(10,3), notes text
      );
    `);
    const shadow = await client.query("SELECT to_regclass('ingredients') = to_regclass('pg_temp.ingredients') AS isolated");
    assert.equal(shadow.rows[0].isolated, true);
    await client.query(`
      INSERT INTO pg_temp.ingredients (id,name,unit,cost_per_unit,current_stock,allergens,created_at) VALUES
      ('old-1','Test sugar','g',10,3,'["milk"]','2020-01-01'),
      ('old-2',' test SUGAR ','g',15,5,'["eggs"]','2022-01-01'),
      ('newest','Test sugar','g',20,7,'["nuts"]','2024-01-01'),
      ('other-unit','Test sugar','ml',30,9,'[]','2025-01-01');
      UPDATE pg_temp.ingredients SET user_id='isolated-admin';
      INSERT INTO pg_temp.ingredients(id,user_id,name,unit,cost_per_unit) VALUES ('foreign','other','Test sugar','g',60);
      INSERT INTO pg_temp.recipe_ingredients VALUES
      ('recipe-row-1','old-1',12.345,'g','keep first note'),
      ('recipe-row-2','old-2',6.789,'g','keep second note');
      INSERT INTO pg_temp.inventory_logs VALUES ('log-1','old-1',2,'keep log');
    `);
    const query = client.query.bind(client);
    pool.query = query;
    pool.connect = async () => ({ query, release() {} });
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.session = { userId: "isolated-admin", userRole: "admin" } as any;
      next();
    });
    registerIngredientMergeRoutes(app);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server!.once("listening", resolve));
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const base = `http://127.0.0.1:${address.port}`;
    const preview = await (await fetch(`${base}/api/admin/ingredient-merge-name-preview`)).json();
    assert.equal(preview.groups.length, 1);
    assert.equal(preview.groups[0].targetId, "newest");
    assert.equal(preview.removedCount, 2);
    const response = await fetch(`${base}/api/admin/ingredient-merge-by-name`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: preview.version, confirmed: true, rule: "newest" }),
    });
    assert.equal(response.status, 200, await response.clone().text());
    assert.deepEqual(await response.json(), { removedCount: 2, recipeLinks: 2, inventoryLinks: 1 });
    const kept = (await query("SELECT * FROM pg_temp.ingredients ORDER BY id")).rows;
    assert.deepEqual(kept.map((row: any) => row.id), ["foreign", "newest", "other-unit"]);
    assert.equal(kept[1].cost_per_unit, "20.0000");
    assert.equal(kept[1].current_stock, "7.000");
    assert.deepEqual(kept[1].allergens, ["nuts"]);
    assert.deepEqual((await query("SELECT * FROM pg_temp.recipe_ingredients ORDER BY id")).rows, [
      { id: "recipe-row-1", ingredient_id: "newest", quantity: "12.345", unit: "g", notes: "keep first note" },
      { id: "recipe-row-2", ingredient_id: "newest", quantity: "6.789", unit: "g", notes: "keep second note" },
    ]);
    assert.equal((await query("SELECT ingredient_id FROM pg_temp.inventory_logs")).rows[0].ingredient_id, "newest");
    const replay = await fetch(`${base}/api/admin/ingredient-merge-by-name`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: preview.version, confirmed: true, rule: "newest" }),
    });
    assert.equal(replay.status, 409);
  } finally {
    if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
    pool.query = originalQuery;
    pool.connect = originalConnect;
    await client.query("ROLLBACK");
    await client.query("DROP TABLE IF EXISTS pg_temp.recipe_ingredients, pg_temp.inventory_logs, pg_temp.ingredients");
    client.release();
    await pool.end();
  }
});
