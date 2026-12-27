import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import { sql } from "drizzle-orm";
import { db, pool } from "./db";
import { calculateLine, decimal, invoiceRead } from "@shared/invoice";
import { registerInvoices } from "./invoice";
import { calculateRecipeMetrics } from "@shared/recipeMetrics";
import { storage } from "./storage";
const line = {
  name: "Czekolada",
  quantity: "6",
  size: "2,5",
  unit: "kg" as const,
  unitNet: "162,50",
  discount: "0",
  net: "975",
  vat: "23",
  gross: "1 199,25",
  uncertain: false,
  nonFood: false,
};
test("PLN: discounts applied once, quantity times pack size, no guesses", () => {
  assert.equal(decimal("1 234,50"), 1234.5);
  assert.ok(Number.isNaN(decimal("1 2,50")));
  assert.equal(calculateLine(line, "net").price, 65);
  assert.equal(calculateLine(line, "gross").price, 79.95);
  const butter = {
    ...line,
    size: "200",
    unit: "g" as const,
    quantity: "5",
    unitNet: "6",
    discount: "10",
    vat: "5",
    gross: "28,35",
    net: "27",
  };
  assert.equal(calculateLine(butter, "net").price, 27);
  assert.equal(
    calculateLine({ ...butter, net: "", gross: "" }, "gross").price,
    28.35,
  );
  // Liquids are billed as 1 l = 1 kg; "pcs" gives a price per piece.
  assert.equal(calculateLine({ ...butter, unit: "ml", size: "200" }, "net").price, 27);
  assert.equal(calculateLine({ ...butter, unit: "pcs", quantity: "1", size: "30", net: "27", unitNet: "" }, "net").price, 0.9);
  for (const item of [
    { size: "0" },
    { quantity: "-1" },
    { net: "6" },
    { unitNet: "abc" },
    { vat: "" },
    { unit: "" },
    { gross: "26,99" },
    { discount: "105" },
  ] as const)
    assert.equal(calculateLine({ ...butter, ...item }, "net").valid, false);
  assert.equal(
    invoiceRead.safeParse({ currency: "EUR", lines: [line] }).success,
    false,
  );
});
test("invoice: single read, private atomic confirmation, stale prices, replay, parent costs and demo", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    for (const table of [
      "users","ai_limits","ai_events",
      "ingredients",
      "invoice_commits",
      "recipes",
      "recipe_ingredients",
      "recipe_subrecipes",
      "categories",
    ])
      await tx.execute(
        sql.raw(
          `CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`,
        ),
      );
    await tx.execute(sql`INSERT INTO users(id,username,password) VALUES ('a','a','test')`);
    t.mock.method(db, "transaction", tx.transaction.bind(tx));
    t.mock.method(
      db.query.recipes,
      "findMany",
      tx.query.recipes.findMany.bind(tx.query.recipes),
    );
    await tx.execute(
      sql`INSERT INTO ingredients(id,user_id,name,unit,cost_per_unit) VALUES ('mine','a','Czekolada','g',45),('other','b','Czekolada','g',45)`,
    );
    await tx.execute(
      sql`INSERT INTO recipes(id,user_id,name) VALUES ('parent','a','Cake'),('child','a','Cream')`,
    );
    await tx.execute(
      sql`INSERT INTO recipe_ingredients(recipe_id,ingredient_id,quantity,unit) VALUES ('child','mine',1000,'g')`,
    );
    await tx.execute(
      sql`INSERT INTO recipe_subrecipes(parent_recipe_id,child_recipe_id,quantity,unit) VALUES ('parent','child',500,'g')`,
    );
    const cost = async () =>
      calculateRecipeMetrics(
        (await storage.getRecipes("a")).find((r) => r.id === "parent")!,
      ).totalCost;
    const app = express();
    let role = "user";
    app.use(express.json(), (req, res, next) => {
      Object.assign(req, { session: { userId: "a", userRole: role } });
      next();
    });
    const client = new OpenAI({ apiKey: "test-only" });
    let reads = 0;
    t.mock.method(client.chat.completions, "create", async () => {
      reads++;
      return {
        choices: [
          {
            message: {
              content: JSON.stringify({ currency: "PLN", lines: [line, line] }),
            },
          },
        ],
      };
    });
    registerInvoices(app, client);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const base = `http://${address.address}:${address.port}/api/`;
      const scan = (bytes: number[]) =>
        fetch(base + "ai/invoice-photo", {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: Buffer.concat([Buffer.from(bytes), Buffer.alloc(120)]),
        });
      assert.equal((await scan([1, 2, 3])).status, 415);
      assert.equal(
        (await (await scan([255, 216, 255])).json()).lines.length,
        2,
      );
      assert.equal(reads, 1);
      const row = { id: "mine", oldPrice: 45, name: "Czekolada", line };
      const added = { ...row, id: null, oldPrice: null, name: "Sugar" };
      const body = {
        owner: "a",
        requestId: randomUUID(),
        basis: "net",
        confirmed: true,
        rows: [row, added],
      };
      const post = async (changes: object = {}) =>
        (
          await fetch(base + "ingredients/import-invoice", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...body, ...changes }),
          })
        ).status;
      assert.equal(await post({ confirmed: false }), 400);
      assert.equal(await post({ owner: "b" }), 403);
      assert.equal(await post({ rows: [row, { ...row, id: "other" }] }), 409);
      assert.equal(await post({ rows: [row, row] }), 409);
      assert.equal(
        await post({ rows: [added, { ...added, name: "SUGAR" }] }),
        409,
      );
      assert.equal(await cost(), 22.5);
      assert.equal(await post(), 200);
      assert.equal(await post(), 200);
      assert.equal(await cost(), 32.5);
      assert.equal(await post({ basis: "gross" }), 409);
      assert.equal(await post({ requestId: randomUUID(), rows: [row] }), 409);
      assert.equal(
        (await tx.execute(sql`SELECT * FROM ingredients WHERE name='Sugar'`))
          .rows.length,
        1,
      );
      assert.equal(
        (
          await tx.execute(
            sql`SELECT * FROM ingredients WHERE user_id='b' AND cost_per_unit=45`,
          )
        ).rows.length,
        1,
      );
      role = "demo";
      assert.equal(await post(), 403);
      assert.equal((await scan([255, 216, 255])).status, 403);
    } finally {
      server.close();
    }
  });
});
