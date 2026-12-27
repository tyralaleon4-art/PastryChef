import { test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { db, pool } from "./db";
import { users, passwordResets } from "@shared/schema";
import { reminderFor, renderMail, welcomeMail, sendReminders } from "./mail";
import { requestReset, resetPassword } from "./password-reset";
import { verifyPassword } from "./auth";
import { verificationToken, verifyEmail } from "./email-verification";

test("mail: reminders, one-time reset links and session revocation", async (t) => {
  t.after(() => pool.end());
  const now = Date.now(), day = 86400000;
  const at = (days: number) => ({ role: "user", subscriptionStatus: "trial" as const, subscriptionExpiresAt: new Date(now + days * day) });
  assert.deepEqual([9, 6, 2, 0.5, -1, -9].map((d) => reminderFor(at(d), now)?.kind ?? null), [null, "7", "3", "1", "expired", null]);
  assert.doesNotMatch(renderMail({ subject: "<b>", lines: ["<script>"] }, true).html, /<script>|<b>/);
  assert.match(renderMail(welcomeMail(false), false).html, /pastry-pro-horizontal\.png/);

  process.env.RESEND_API_KEY = "test-only";
  const sent: any[] = [];
  let ok = true;
  t.mock.method(globalThis, "fetch", async (_url: string, init: any) => {
    sent.push(JSON.parse(init.body));
    return { ok, status: ok ? 200 : 500 };
  });
  await db.transaction(async (tx) => {
    for (const table of ["users", "password_resets", "mail_log", "session"])
      await tx.execute(sql.raw(`create temp table ${table} (like public.${table} including all) on commit drop`));
    for (const k of ["select", "insert", "delete", "update"] as const) t.mock.method(db, k, tx[k].bind(tx));
    t.mock.method(db, "transaction", (fn: any) => tx.transaction(fn));
    await tx.insert(users).values({ id: "a", username: "ala", password: "old", email: "a@example.test", verifiedEmail: "a@example.test", subscriptionStatus: "trial", subscriptionExpiresAt: new Date(now + 2 * day) });
    await tx.execute(sql`insert into session values ('one', '{"userId":"a"}', now()), ('two', '{"userId":"b"}', now())`);

    ok = false; await sendReminders(now); ok = true;
    await sendReminders(now); await sendReminders(now);
    assert.equal(sent.length, 2, "failed send retried once, successful one never repeated");

    await requestReset("nobody@example.test", true);
    await requestReset("a@example.test", true);
    await requestReset("a@example.test", true);
    assert.equal(sent.length, 3);
    const token = () => /#([\w-]+)/.exec(sent.at(-1).text)![1];
    const [stored] = await tx.select().from(passwordResets);
    assert.notEqual(stored.tokenHash, token());
    assert.equal(await resetPassword("x".repeat(43), "newpass1"), null);
    assert.ok(await resetPassword(token(), "newpass1"));
    assert.equal(await resetPassword(token(), "newpass2"), null);
    const [user] = await tx.select().from(users).where(eq(users.id, "a"));
    assert.ok(await verifyPassword("newpass1", user.password));
    const left = await tx.execute(sql`select sid from session`);
    assert.deepEqual(left.rows.map((r) => r.sid), ["two"]);

    await requestReset("a@example.test", false);
    await tx.update(users).set({ email: "b@example.test" });
    assert.equal(await resetPassword(token(), "newpass3"), null, "email change kills link");

    const before = sent.length;
    await requestReset("b@example.test", true);
    await sendReminders(now + day);
    assert.equal(sent.length, before, "unconfirmed address gets no reset or reminder");
    const link = verificationToken({ id: "a", email: "b@example.test" });
    assert.equal(await verifyEmail(link.slice(0, -2) + "xx"), null);
    assert.equal(await verifyEmail(link, Date.now() + 49 * 3600000), null);
    assert.equal(await verifyEmail(verificationToken({ id: "a", email: "old@example.test" })), null);
    assert.ok(await verifyEmail(link));
    await requestReset("b@example.test", true);
    assert.equal(sent.length, before + 1);
  });
});
