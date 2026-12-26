import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import session from "express-session";
import { sql } from "drizzle-orm";
import OpenAI from "openai";
import { db, pool } from "./db";
import { registerPhotoRecipes } from "./photo-recipe";
import { storage } from "./storage";
import { calculateRecipeMetrics } from "@shared/recipeMetrics";

test("photo: read-only draft, failures, confirmation, atomic save, ownership, duplicate and reopen", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    for (const table of [
      "users","ai_limits","ai_events",
      "recipes",
      "ingredients",
      "recipe_ingredients",
      "categories",
      "recipe_subrecipes",
    ]) {
      await tx.execute(
        sql.raw(
          `CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`,
        ),
      );
    }
    await tx.execute(sql`INSERT INTO users(id,username,password) VALUES ('a','a','test')`);
    t.mock.method(db, "transaction", tx.transaction.bind(tx));
    t.mock.method(
      db.query.recipes,
      "findFirst",
      tx.query.recipes.findFirst.bind(tx.query.recipes),
    );
    await tx.execute(
      sql`INSERT INTO ingredients(id,user_id,name,unit,cost_per_unit) VALUES ('mine','a','Sugar','g',10),('other','b','Sugar','g',50)`,
    );
    const app = express();
    app.use(
      express.json(),
      session({
        secret: randomUUID(),
        resave: false,
        saveUninitialized: false,
      }),
    );
    app.use((req, _res, next) => {
      req.session.userId = "a";
      next();
    });
    const client = new OpenAI({ apiKey: "test-only" });
    let content = "";
    t.mock.method(client.chat.completions, "create", async () => {
      if (!content) throw new Error("provider offline");
      return { choices: [{ message: { content } }] };
    });
    registerPhotoRecipes(app, client);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const base = `http://${address.address}:${address.port}/api/`;
      const scan = () =>
        fetch(base + "ai/recipe-photo", {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: Buffer.concat([
            Buffer.from([255, 216, 255]),
            Buffer.alloc(128),
          ]),
        });
      assert.equal((await scan()).status, 502);
      content = '{"ingredients":[]}';
      assert.equal((await scan()).status, 422);
      content = JSON.stringify({
        name: "Cream",
        ingredients: [
          {
            name: "Sugar",
            unit: "g",
            quantity: null,
            uncertain: true,
            source: "? g sugar",
          },
        ],
        instructions: ["Mix"],
      });
      assert.deepEqual(await (await scan()).json(), JSON.parse(content));
      const save = (body: object) =>
        fetch(base + "recipes/import-photo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      const cream = {
        name: "Cream",
        ingredientId: null,
        price: "20",
        quantity: "200",
        unit: "g",
      };
      const sugar = {
        name: "Sugar",
        ingredientId: "mine",
        quantity: "50",
        unit: "g",
      };
      const form = {
        name: "Cream",
        instructions: ["Mix well"],
        confirmed: true,
        ingredients: [cream, sugar],
      };
      assert.equal((await save({ ...form, confirmed: false })).status, 400);
      assert.equal(
        (
          await save({
            ...form,
            ingredients: [cream, { ...sugar, ingredientId: "other" }],
          })
        ).status,
        409,
      );
      assert.equal(
        (await tx.execute(sql`select * from recipes`)).rows.length,
        0,
      );
      assert.equal(
        (await tx.execute(sql`select * from ingredients`)).rows.length,
        2,
      );
      const created = await save(form);
      assert.equal(created.status, 201);
      const { id } = await created.json();
      const result = await storage.getRecipe(id, "a");
      assert.ok(result);
      assert.deepEqual(result.instructions, form.instructions);
      assert.equal(calculateRecipeMetrics(result).totalCost, 4.5);
      assert.equal(await storage.getRecipe(id, "b"), undefined);
      assert.equal((await save(form)).status, 409);
      assert.equal((await save({ ...form, name: "Other" })).status, 409);
    } finally {
      server.close();
    }
  });
});
