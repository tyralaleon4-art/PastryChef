import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { sql } from "drizzle-orm";
import { db, pool } from "./db";
import { registerFirstSteps } from "./first-steps";
import { noStudio } from "@shared/studio";
import { statuses, steps } from "@shared/first-steps";

test("First steps: private, resumable and based on actual records", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`create temp table setup_flags (like public.setup_flags including all) on commit drop`,
    );
    await tx.execute(
      sql`create temp table ingredients (id text,user_id text,cost_per_unit numeric) on commit drop`,
    );
    await tx.execute(sql`insert into ingredients values ('i','a',55)`);
    await tx.execute(
      sql`create temp table recipes (id text,user_id text,is_active boolean) on commit drop`,
    );
    await tx.execute(sql`insert into recipes values ('r','a',true)`);
    for (const k of ["select", "insert", "delete"] as const)
      t.mock.method(db, k, tx[k].bind(tx));
    const app = express();
    let userId = "a";
    app.use(express.json(), (req, res, next) => {
      Object.assign(req, {
        session: { userId, userRole: userId === "demo" ? "demo" : "user" },
      });
      next();
    });
    registerFirstSteps(app);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const addr = server.address();
      if (!addr || typeof addr === "string") throw Error();
      const url = `http://127.0.0.1:${addr.port}/api/first-steps`;
      const patch = async (body: unknown, status = 204) =>
        assert.equal(
          (
            await fetch(url, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            })
          ).status,
          status,
        );
      const read = async () => (await fetch(url)).json();
      const initial = await read();
      assert.equal(
        statuses(noStudio, false, initial).filter((r) => r.done).length,
        0,
      );
      for (const step of steps)
        await patch({ action: "skip", step, value: true });
      assert.ok(
        statuses(noStudio, false, await read()).every(
          (r) => r.skipped && !r.done,
        ),
      );
      await patch({ action: "skip", step: "logo", value: false });
      await patch({ action: "hide", value: true });
      await patch({ action: "prices", id: "i", price: 54 }, 409);
      await patch({ action: "quote", id: "r", net: 0 }, 400);
      assert.equal((await read()).prices, false);
      assert.equal((await read()).quote, false);
      const prices = { action: "prices", id: "i", price: 55 },
        quote = { action: "quote", id: "r", net: 100 };
      await patch(prices);
      await patch(quote);
      userId = "b";
      assert.deepEqual(await read(), initial);
      await patch(prices, 409);
      await patch(quote, 409);
      userId = "";
      assert.equal((await fetch(url)).status, 401);
      userId = "demo";
      assert.equal((await fetch(url)).status, 403);
      userId = "a";
      const saved = await read();
      assert.equal(saved.hidden, true);
      assert.ok(!saved.skipped.includes("logo"));
      await patch({ action: "hide", value: false });
      assert.equal((await read()).hidden, false);
      assert.ok(
        statuses(
          { name: "Test", logo: "stored", hourlyRate: 55, margin: 0 },
          true,
          saved,
        ).every((r) => r.done && !r.skipped),
      );
    } finally {
      server.close();
    }
  });
});
