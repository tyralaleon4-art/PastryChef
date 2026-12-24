import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { sql } from "drizzle-orm";
import { db, pool } from "./db";
import { registerRecipeProtection } from "./recipe-protection";
import { storage } from "./storage";

test("recipe recovery protects links, archive dependencies, account boundaries and draft revisions", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    for (const table of [
      "recipes",
      "ingredients",
      "recipe_subrecipes",
      "production_plan_recipes",
      "recipe_ingredients",
      "recipe_drafts",
      "categories",
      "ingredient_categories",
    ])
      await tx.execute(
        sql.raw(
          `CREATE TEMP TABLE ${table} (LIKE public.${table} INCLUDING ALL) ON COMMIT DROP`,
        ),
      );
    t.mock.method(db, "transaction", tx.transaction.bind(tx));
    await tx.execute(
      sql`insert into recipes(id,name,user_id,public_share_token) values ('cake','Cake','a','link'),('part','Jam','a',null),('plan','Planned','a',null),('secret','Private','b',null),('old','Old','a',null)`,
    );
    await tx.execute(
      sql`insert into recipe_subrecipes(parent_recipe_id,child_recipe_id,quantity) values('cake','part',123)`,
    );
    await tx.execute(
      sql`insert into production_plan_recipes(plan_id,recipe_id,target_weight) values('plan-id','plan',250)`,
    );
    await tx.execute(
      sql`insert into ingredients(id,user_id,name,unit,cost_per_unit) values('sugar','a','Sugar','g',5),('other','b','Private','kg',6)`,
    );
    await tx.execute(
      sql`insert into recipe_ingredients(recipe_id,ingredient_id,quantity,unit) values('part','sugar',100,'g')`,
    );
    const app = express();
    app.use(express.json());
    let owner = "a";
    app.use((req, res, next) => {
      Object.assign(req, {
        session: {
          userId: owner,
          userRole: owner === "demo" ? "demo" : "user",
        },
      });
      next();
    });
    registerRecipeProtection(app, tx as unknown as typeof db);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== "string");
      const call = (
        path: string,
        method = "GET",
        data?: object,
        expectedOwner = owner,
      ) =>
        fetch(`http://${addr.address}:${addr.port}/api/recipe-data/${path}`, {
          method,
          headers: {
            "Content-Type": "application/json",
            "X-Draft-Owner": expectedOwner,
          },
          body: JSON.stringify(data),
        });
      const exported = await (await call("export")).json();
      assert.equal(exported.recipes.length, 4);
      assert.doesNotMatch(JSON.stringify(exported), /Private|publicShareToken/);
      assert.equal(exported.recipeIngredients[0].ingredientId, "sugar");
      assert.equal(exported.recipeSubrecipes[0].childRecipeId, "part");
      await assert.rejects(storage.deleteRecipe("plan", "a"), /PLAN_IN_USE/);
      await assert.rejects(
        storage.deleteRecipe("part", "a"),
        /SUBRECIPE_IN_USE/,
      );
      assert.equal(await storage.deleteRecipe("cake", "b"), false);
      assert.ok(await storage.deleteRecipe("cake", "a"));
      assert.equal(await storage.deleteRecipe("cake", "a"), false);
      await assert.rejects(
        storage.deleteRecipe("part", "a"),
        /SUBRECIPE_IN_USE/,
      );
      await tx.execute(
        sql`update recipes set is_active=false,deleted_at=now()-interval '721 hours' where id='old'`,
      );
      assert.equal((await call("trash/old/restore", "POST")).status, 404);
      assert.deepEqual(
        (await (await call("trash")).json()).map((r: any) => r.id),
        ["cake"],
      );
      owner = "b";
      assert.deepEqual(await (await call("trash")).json(), []);
      assert.equal((await call("trash/cake/restore", "POST")).status, 404);
      owner = "a";
      assert.equal((await call("trash/cake/restore", "POST")).status, 204);
      const restored = await tx.execute(
        sql`select r.public_share_token, s.quantity from recipes r join recipe_subrecipes s on r.id=s.parent_recipe_id where r.id='cake' and r.is_active and r.deleted_at is null`,
      );
      assert.deepEqual(restored.rows, [
        { public_share_token: null, quantity: "123.000" },
      ]);
      const data = {
        name: "Test",
        description: "",
        categoryId: "",
        instructions: ["step"],
        recipeIngredients: [],
        recipeSubrecipes: [],
        totalYieldGrams: "",
        isVegan: false,
        isGlutenFree: false,
        isLactoseFree: false,
      };
      const draft = "drafts/new";
      const { revision } = await (
        await call(draft, "PUT", { revision: null, data })
      ).json();
      assert.ok(revision);
      assert.equal(
        (await call(draft, "PUT", { revision: null, data })).status,
        409,
      );
      assert.deepEqual((await (await call(draft)).json()).data, data);
      owner = "";
      assert.equal((await call(draft)).status, 401);
      assert.equal((await call("export")).status, 401);
      assert.equal((await call("trash")).status, 401);
      owner = "b";
      assert.equal(
        (await call(draft, "PUT", { revision: null, data }, "a")).status,
        403,
      );
      assert.equal(await (await call(draft)).json(), null);
      assert.equal(
        (await call("drafts/cake", "PUT", { revision: null, data })).status,
        404,
      );
      owner = "a";
      const changed = await (
        await call(draft, "PUT", {
          revision,
          data: { ...data, name: "Changed" },
        })
      ).json();
      assert.equal(
        (await call(draft + "?revision=" + revision, "DELETE")).status,
        409,
      );
      assert.equal(
        (await call(draft + "?revision=" + changed.revision, "DELETE")).status,
        204,
      );
      assert.equal(await (await call(draft)).json(), null);
      owner = "demo";
      for (const path of ["export", "trash", draft])
        assert.equal((await call(path)).status, 403);
    } finally {
      server.close();
    }
  });
});
