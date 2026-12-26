import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import express from "express";
import { pool } from "./db";
import { meter, runAI } from "./ai-usage";
import { period, defaults } from "@shared/ai-usage";
import { registerAIRoutes } from "./ai-routes";
import { registerChatRoutes } from "./replit_integrations/chat";
import { openai } from "./ai-provider";
const usage = {
  model: "gpt-6-luna",
  usage: {
    prompt_tokens: 1000,
    completion_tokens: 100,
    prompt_tokens_details: { cached_tokens: 100 },
  },
};
test("Warsaw month boundary in summer and winter; no trial reset; real costs only", () => {
  assert.deepEqual(period(false, new Date("2026-12-31T22:59:59Z")), {
    key: "2026-12",
    renew: "2027-01-01",
  });
  assert.equal(period(false, new Date("2026-12-31T23:00:00Z")).key, "2027-01");
  assert.equal(period(false, new Date("2026-06-30T22:00:00Z")).key, "2026-07");
  assert.equal(period(true, new Date("2026-06-30T22:00:00Z")).key, "trial");
  assert.equal(meter(usage).usd, 0.000141);
  assert.equal(meter({ ...usage, model: "other" }).usd, undefined);
  assert.equal(meter({ model: "gpt-6-luna" }).usd, undefined);
});
test("AI accounting across routes: races, failures, replay, user and admin controls, plan change, bulk and chat", async (t) => {
  const id = randomUUID();
  await pool.query(
    `insert into users(id,username,password,subscription_status) values($1::varchar,$1::text,'disabled','trial')`,
    [id],
  );
  const app = express();
  let role = "user";
  app.use(express.json(), (req, res, next) => {
    Object.assign(req, { session: { userId: id, userRole: role } });
    next();
  });
  registerAIRoutes(app);
  registerChatRoutes(app);
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await pool.query("delete from ingredients where user_id=$1", [id]);
    await pool.query("delete from users where id=$1", [id]);
    await pool.end();
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const call = (path: string, method = "GET", body?: object) =>
    fetch(`http://${address.address}:${address.port}/api/${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const admin = `admin/ai-usage/${id}`;
  const info = async (path = "ai/usage") => {
    const r = await call(path);
    assert.equal(r.status, 200);
    return r.json();
  };
  assert.deepEqual((await info()).limits, defaults.trial);
  assert.equal((await info()).usd, undefined);
  assert.equal((await call(admin)).status, 403);
  role = "admin";
  assert.equal(
    (
      await call(admin, "PUT", {
        plan: "trial",
        limits: { ...defaults.trial, invoice: -1 },
      })
    ).status,
    400,
  );
  const set = (n: number) =>
    call(admin, "PUT", {
      plan: "trial",
      limits: { ...defaults.trial, invoice: n, ingredient: 2 },
    });
  assert.equal((await set(1)).status, 200);
  let calls = 0;
  const work = async (track: (r: typeof usage) => void) => {
    calls++;
    track(usage);
    return "read";
  };
  await assert.rejects(
    runAI(id, "invoice", "failed", async (track) => {
      track(usage);
      throw Error("bad");
    }),
    /bad/,
  );
  const results = await Promise.allSettled(
    ["a", "b", "c"].map((k) => runAI(id, "invoice", k, work)),
  );
  assert.equal(calls, 1);
  assert.equal(
    results.filter(
      (r) => r.status === "rejected" && r.reason.code === "AI_LIMIT",
    ).length,
    2,
  );
  const key = ["a", "b", "c"][
    results.findIndex((r) => r.status === "fulfilled")
  ];
  assert.equal(await runAI(id, "invoice", key, work), "read");
  assert.equal(calls, 1);
  const status = await info(admin);
  assert.equal(status.used.invoice, 1);
  assert.equal(status.usd, 0.000282);
  await set(2);
  await runAI(id, "invoice", "second", work, undefined, "id1");
  await pool.query(
    "update ai_events set started=now()-interval '7 minutes' where user_id=$1",
    [id],
  );
  assert.equal(
    await runAI(id, "invoice", "second", work, undefined, "id1"),
    "read",
  );
  assert.equal(calls, 2);
  await set(0);
  assert.equal((await info()).used.invoice, 2);
  await pool.query(
    "insert into ingredients(user_id,name,unit,cost_per_unit) select $1,'test'||i,'kg',1 from generate_series(1,4) i",
    [id],
  );
  let streams = 0;
  t.mock.method(
    openai.chat.completions,
    "create",
    async ({ stream }: { stream?: boolean }) => {
      if (stream) {
        streams++;
        return [
          { choices: [{ delta: { content: "hello" }, finish_reason: "stop" }] },
          { ...usage, choices: [] },
        ];
      }
      return {
        ...usage,
        choices: [
          {
            message: {
              content: JSON.stringify({
                name: "test",
                pricePerKg: 1,
                caloriesPer100g: 1,
                proteinPer100g: 1,
                carbsPer100g: 1,
                fatPer100g: 1,
                fiberPer100g: 1,
              }),
            },
          },
        ],
      };
    },
  );
  assert.equal(
    (await call("ai/ingredient-info", "POST", { name: "test" })).status,
    200,
  );
  const bulk = await (await call("ai/fill-nutrition", "POST", {})).json();
  assert.equal(bulk.updated, 1);
  assert.equal(bulk.limited, true);
  assert.equal((await info()).used.ingredient, 2);
  const convo = await (
    await call("conversations", "POST", { title: "test" })
  ).json();
  const chat = () =>
    call("ai/recipe-chat", "POST", {
      conversationId: convo.id,
      message: "question",
    });
  assert.match(await (await chat()).text(), /"done":true/);
  assert.equal((await chat()).status, 409);
  assert.equal(streams, 1);
  assert.deepEqual(
    (await info("conversations/" + convo.id)).messages.map(
      (m: any) => m.content,
    ),
    ["question", "hello"],
  );
  assert.match(
    await (
      await call(`conversations/${convo.id}/messages`, "POST", {
        content: "another",
      })
    ).text(),
    /"done":true/,
  );
  assert.equal((await info()).used.chat, 2);
  await pool.query(
    "update users set subscription_status='active' where id=$1",
    [id],
  );
  assert.deepEqual((await info()).limits, defaults.active);
  assert.equal((await info()).used.invoice, 0);
  assert.equal((await set(1)).status, 409);
  await runAI(id, "recipe", "unknown", async () => 1);
  assert.equal((await info(admin)).usd, null);
  await pool.query("update users set subscription_status='trial' where id=$1", [
    id,
  ]);
  assert.equal((await info()).used.invoice, 2);
  await pool.query("update users set role='admin' where id=$1", [id]);
  assert.equal((await info()).plan, "active");
  await pool.query("update users set role='demo' where id=$1", [id]);
  await assert.rejects(runAI(id, "chat", "x", work), /AI_DISABLED/);
});
