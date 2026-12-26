import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import sharp from "sharp";
import { sql } from "drizzle-orm";
import { db, pool } from "./db";
import { storage } from "./storage";
import { registerRoutes } from "./routes";
import { noStudio } from "@shared/studio";
import { calculatePricing } from "@shared/recipeMetrics";

test("studio: own logo, preview, validation, PL/EN plan, fallback and removal", async (t) => {
  t.after(() => pool.end());
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`create temp table studios (like public.studios including all) on commit drop`,
    );
    for (const k of ["select", "insert"] as const)
      t.mock.method(db, k, tx[k].bind(tx));
    let id = "a";
    t.mock.method(storage, "getUser", async (id: string) => ({
      id,
      language: id === "b" ? "en" : "pl",
      role: id === "demo" ? "demo" : "user",
    }));
    t.mock.method(storage, "getRecipes", async () => []);
    t.mock.method(
      storage,
      "getProductionPlan",
      async (plan: string, user: string) =>
        plan === user ? { name: "Plan", productionPlanRecipes: [] } : undefined,
    );
    const app = express();
    app.use(express.json(), (req, res, next) => {
      Object.assign(req, {
        session: { userId: id, userRole: id === "demo" ? "demo" : "user" },
      });
      next();
    });
    const server = await registerRoutes(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
      const addr = server.address();
      assert.ok(addr && typeof addr !== "string");
      const url = `http://${addr.address}:${addr.port}/api/`;
      const save = (body: object) =>
        fetch(url + "studio", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      const get = async () => (await fetch(url + "studio")).json();
      const preview = (body: Buffer) =>
        fetch(url + "studio/preview", {
          method: "POST",
          headers: { "Content-Type": "image/png" },
          body,
        });
      const plan = async () =>
        (await fetch(url + `production-plans/${id}/print`)).text();
      assert.deepEqual(await get(), noStudio);
      assert.equal((await preview(Buffer.from("<svg/>"))).status, 422);
      const png = await sharp({
        create: { width: 640, height: 320, channels: 3, background: "red" },
      })
        .png()
        .toBuffer();
      const { logo } = await (await preview(png)).json();
      assert.match(logo, /^data:image\/jpeg/);
      const data = { name: "Tort <A>", logo, hourlyRate: 66.75, margin: 40 };
      for (const invalid of [
        { margin: 100 },
        { hourlyRate: -1 },
        { logo: "data:image/jpeg;base64,abcd" },
        { userId: "b" },
        { logo: "https://example.com" },
      ])
        assert.ok(!(await save({ ...data, ...invalid })).ok);
      assert.equal((await save(data)).status, 200);
      const saved = await get();
      assert.equal(saved.hourlyRate, 66.75);
      assert.equal(saved.margin, 40);
      const html = await plan();
      assert.match(html, /Plan produkcji/);
      assert.match(html, /Tort &lt;A&gt;/);
      assert.ok(html.includes(saved.logo));
      assert.ok(!html.includes("66.75"));
      id = "b";
      assert.equal(
        (await fetch(url + "studio", { headers: { "X-Studio-Owner": "a" } }))
          .status,
        409,
      );
      assert.deepEqual(await get(), noStudio);
      assert.equal((await fetch(url + "production-plans/a/print")).status, 404);
      await save({ ...noStudio, name: "Studio B" });
      const english = await plan();
      assert.match(english, /Production plan/);
      assert.match(english, /Studio B/);
      assert.ok(!english.includes(saved.logo));
      id = "demo";
      assert.equal((await save(data)).status, 403);
      assert.equal((await fetch(url + "studio")).status, 403);
      assert.match(await plan(), /logo-pastry-pro-light/);
      id = "a";
      assert.deepEqual(await get(), saved);
      await save({ ...saved, logo: null });
      assert.equal((await get()).logo, null);
      assert.match(await plan(), /logo-pastry-pro-light/);
    } finally {
      server.close();
    }
  });
});
test("margin uses production including labour, while food cost uses ingredients only", () => {
  const params = {
    totalCost: 18,
    packagingCost: 2,
    overheadCost: 10,
    hourlyRate: 60,
    minutes: 30,
    marginPercent: 40,
    targetFoodCostPercent: 25,
    vatRatePercent: 8,
    portions: 10,
  };
  const p = calculatePricing(params);
  assert.equal(p.totalProductionCost, 60);
  assert.equal(p.suggestedNetTotal, 100);
  assert.equal(p.profitTotal, 40);
  assert.equal(p.suggestedGrossTotal, 108);
  assert.equal(
    calculatePricing({ ...params, marginPercent: 0 }).suggestedNetTotal,
    60,
  );
  assert.equal(
    calculatePricing({ ...params, marginPercent: null }).suggestedNetTotal,
    240,
  );
});
