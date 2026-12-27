import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { sql } from "drizzle-orm";
import { registerStarter } from "./starter-routes";
import { db, pool } from "./db";
import { seedCatalog } from "./catalog";
test("admin kit: consent, isolation, repeat delivery, recipient edits, active gifts on signup", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    for (const table of [
      "starter_kit",
      "starter_copies",
      "users",
      "ingredients",
      "ingredient_categories",
      "recipes",
      "recipe_ingredients",
      "recipe_subrecipes",
      "categories",
    ])
      await tx.execute(
        sql.raw(
          `CREATE TEMP TABLE ${table}(LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`,
        ),
      );
    t.mock.method(db, "transaction", tx.transaction.bind(tx));
    await tx.execute(
      sql`INSERT INTO users(id,username,password,role) VALUES('a','owner','-','admin'),('b','client','-','user'),('d','demo','-','demo')`,
    );
    await tx.execute(
      sql`INSERT INTO recipes(id,user_id,name,instructions,public_share_token) VALUES('cake','a','Tort','["Assemble"]','private123'),('part','a','Krem','["Mix"]',null),('private','b','Krem','[]',null)`,
    );
    await tx.execute(
      sql`INSERT INTO ingredients(id,user_id,name,unit,cost_per_unit,supplier,current_stock) VALUES('x','a','Test Base','kg',999,'secret shop',88),('y','b','test base','kg',15,'client shop',4),('z','a','Special','kg',33,'private shop',2)`,
    );
    await tx.execute(
      sql`INSERT INTO recipe_ingredients(recipe_id,ingredient_id,quantity,unit,notes) VALUES('part','x',12.345,'g','private'),('cake','z',14,'g','private')`,
    );
    await tx.execute(
      sql`INSERT INTO recipe_subrecipes(parent_recipe_id,child_recipe_id,quantity,unit) VALUES('cake','part',22,'g')`,
    );
    const app = express();
    app.use(express.json(), (req, res, next) => {
      req.session = {
        userId: "a",
        userRole: req.headers["x-role"] || "admin",
      } as any;
      next();
    });
    registerStarter(app);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== "string");
      const call = async (body?: object, status = 200, role = "admin") => {
        const res = await fetch(
          `http://127.0.0.1:${addr.port}/api/admin/starter`,
          {
            method: body ? "POST" : "GET",
            headers: { "content-type": "application/json", "x-role": role },
            body: JSON.stringify(body),
          },
        );
        const text = await res.text();
        assert.equal(res.status, status, text.slice(0, 180));
        return JSON.parse(text);
      };
      await call(undefined, 403, "user");
      const first = await call();
      assert.equal(first.items.length, 286);
      assert.equal(first.sources.length, 2);
      const item = {
        id: "",
        name: "Test Base",
        unit: "kg",
        price: 10,
        category: "Test",
        weight: null,
        allergens: ["Mleko"],
      };
      await call({ action: "item", item, version: 0 });
      await call({ action: "item", item, version: 1 }, 409);
      await call({ action: "gift", version: 1, id: "private" }, 409);
      const draft = { action: "gift", version: 1, id: "cake" };
      const check = await call(draft);
      assert.equal(check.gift.parts.length, 2);
      assert.doesNotMatch(JSON.stringify(check), /private|shop|999/);
      await call({ ...draft, stamp: check.stamp });
      const req = {
        action: "deliver",
        base: true,
        gifts: ["cake"],
        version: 2,
        target: "all",
      };
      await call({ ...req, target: "d" }, 409);
      const prev = await call(req);
      assert.equal(prev.rows.length, 1);
      assert.equal(prev.rows[0].recipes, 2);
      assert.equal(prev.rows[0].items, 287);
      const count = async () =>
        Number(
          (
            await tx.execute(
              sql`SELECT count(*) AS n FROM recipes WHERE user_id='b'`,
            )
          ).rows[0].n,
        );
      assert.equal(await count(), 1);
      await call({ ...req, stamp: "bad" }, 409);
      await call({ ...req, stamp: prev.stamp });
      assert.equal(await count(), 3);
      const rec = (
        await tx.execute(
          sql`SELECT child.name,i.id,i.cost_per_unit,i.current_stock,i.supplier,l.quantity,l.notes FROM recipes r JOIN recipe_subrecipes s ON s.parent_recipe_id=r.id JOIN recipes child ON child.id=s.child_recipe_id JOIN recipe_ingredients l ON l.recipe_id=child.id JOIN ingredients i ON i.id=l.ingredient_id WHERE r.user_id='b' AND child.user_id='b' AND r.public_share_token IS NULL`,
        )
      ).rows;
      assert.deepEqual(rec, [
        {
          name: "Krem (Pastry Pro 1)",
          id: "y",
          cost_per_unit: "15.0000",
          current_stock: "4.000",
          supplier: "client shop",
          quantity: "12.345",
          notes: null,
        },
      ]);
      await tx.execute(
        sql`UPDATE recipes SET name='Personal' WHERE user_id='b' AND name='Tort'`,
      );
      const repeat = (await call(req)).rows[0];
      assert.equal(repeat.items + repeat.recipes, 0);
      await call({ action: "auto", id: "cake", auto: true, version: 2 });
      await call({ ...req, stamp: prev.stamp }, 409);
      await tx.execute(
        sql`UPDATE recipes SET instructions='["PRIVATE EDIT"]' WHERE id='cake'`,
      );
      await seedCatalog(tx, "new");
      const fresh = (
        await tx.execute(
          sql`SELECT r.instructions,i.supplier,i.current_stock,i.cost_per_unit FROM recipes r JOIN recipe_ingredients l ON l.recipe_id=r.id JOIN ingredients i ON i.id=l.ingredient_id WHERE r.user_id='new' AND r.name='Tort' AND i.user_id='new'`,
        )
      ).rows;
      assert.deepEqual(fresh, [
        {
          instructions: ["Assemble"],
          supplier: null,
          current_stock: "0.000",
          cost_per_unit: "0.0000",
        },
      ]);
      await call({ action: "withdraw", id: "cake", version: 3 });
      await seedCatalog(tx, "later");
      assert.equal(
        (await tx.execute(sql`SELECT id FROM recipes WHERE user_id='later'`))
          .rows.length,
        0,
      );
      assert.equal(await count(), 3);
    } finally {
      server.close();
    }
  });
});
