import { test } from "node:test";
import assert from "node:assert/strict";
import { endWarsaw, extendDate, matches, indicators } from "./owner";
import { annualPlan } from "./subscription";
test("access extensions across DST, trial cohort and owner filters", () => {
  assert.equal(endWarsaw("2026-03-29"), "2026-03-29T21:59:59.999Z");
  assert.equal(endWarsaw("2026-10-25"), "2026-10-25T22:59:59.999Z");
  assert.equal(extendDate("2026-03-25", 7, "2026-03-28"), "2026-04-04");
  assert.equal(extendDate("2026-12-28", 7, "2026-03-28"), "2027-01-04");
  const now = Date.parse("2026-12-26T12:00:00Z");
  const account = {
    role: "user",
    username: "Aaa",
    email: "Bbb@example.org",
    displayName: null,
    subscriptionStatus: "active" as const,
    subscriptionExpiresAt: new Date(now + 7 * 86400000).toISOString(),
    createdAt: new Date(now - 86400000).toISOString(),
  };
  assert.ok(matches(account, "soon", "BBb", now));
  assert.ok(matches(account, "new", "aaa", now));
  assert.ok(!matches(account, "soon", "", now - 1));
  assert.ok(!matches({ ...account, role: "admin" }, "soon", "", now));
  assert.ok(
    matches({ ...account, subscriptionExpiresAt: null }, "unlimited", "", now),
  );
  const vip = {
    ...account,
    accessKind: "vip" as const,
    subscriptionExpiresAt: null,
  };
  assert.ok(matches(vip, "vip", "", now));
  assert.ok(!matches(vip, "unlimited", "", now));
  const paid = {
    ...account,
    accessKind: "paid" as const,
    trialStartedAt: account.createdAt,
    convertedAt: account.createdAt,
  };
  const result = indicators(
    [
      account,
      vip,
      paid,
      { ...paid, subscriptionStatus: "expired", convertedAt: null },
    ],
    now,
  );
  assert.equal(result.tracked, 2);
  assert.equal(result.converted, 1);
  assert.equal(
    result.annual,
    annualPlan.vat === "pending" ? null : annualPlan.price,
  );
});
