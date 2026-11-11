import { test } from "node:test";
import assert from "node:assert/strict";
import { buildIngredientMergePlan, type IngredientRow } from "./ingredient-merge-plan";

const row = (id: string, extra: Record<string, unknown> = {}): IngredientRow => ({
  id, name: "Cukier", unit: "kg", cost_per_unit: "4.0000", current_stock: "2.000",
  allergens: ["milk", "nuts"], supplier: null, category_id: "category-a",
  created_at: new Date("2026-01-01"), user_id: "creator-a", ...extra,
});

test("keeps newest creation, not the largest ID or oldest record; no stock summing", () => {
  const a = row("z"), b = row("a", { created_at: new Date("2026-02-01"), cost_per_unit: "9.0000", current_stock: "7.000" });
  const plan = buildIngredientMergePlan([a, b]);
  assert.equal(plan.groups[0].targetId, "a");
  assert.deepEqual(plan.groups[0].sourceIds, ["z"]);
  assert.equal(plan.groups[0].kept.current_stock, "7.000");
  assert.equal(plan.groups[0].discarded[0].cost_per_unit, "4.0000");
  assert.equal(plan.removedCount, 1);
  assert.deepEqual(plan.manualIds, []);
  assert.equal(plan.version, buildIngredientMergePlan([b, a]).version);
});

test("same-name business differences now merge with newest metadata", () => {
  for (const extra of [
    { cost_per_unit: "5.0000" }, { current_stock: "3.000" }, { allergens: [] },
    { supplier: "X" }, { category_id: "category-b" }, { protein_per_100g: "2.00" },
    { expiry_date: new Date() }, { future_field: true },
  ]) {
    const newer = row("b", { ...extra, created_at: "2026-03-01T00:00:00Z" });
    const plan = buildIngredientMergePlan([row("a"), newer]);
    assert.equal(plan.removedCount, 1, JSON.stringify(extra));
    assert.equal(plan.groups[0].targetId, "b");
    assert.deepEqual(plan.groups[0].kept, newer);
  }
});

test("three differing copies form one batch; units never cross", () => {
  const plan = buildIngredientMergePlan([row("a"), row("b"), row("c", { cost_per_unit: "9.0000" }), row("d", { unit: "g" })]);
  assert.equal(plan.removedCount, 2);
  assert.equal(plan.groups[0].targetId, "c");
  assert.deepEqual(plan.manualIds, ["c", "d"]);
});

test("name casing and surrounding spaces ignored, different names preserved", () => {
  const plan = buildIngredientMergePlan([row("a"), row("b", { name: " cukier " }), row("c", { name: "Sól" })]);
  assert.equal(plan.removedCount, 1);
  assert.equal(plan.groups[0].targetId, "b");
});

test("metadata edits, new copy or newer creation invalidate preview", () => {
  const original = buildIngredientMergePlan([row("a"), row("b")]);
  for (const rows of [
    [row("a"), row("b", { current_stock: "1.000" })],
    [row("a"), row("b"), row("c")],
    [row("a", { created_at: new Date("2026-05-01") }), row("b")],
  ]) assert.notEqual(original.version, buildIngredientMergePlan(rows).version);
});

test("missing creation time is older; ties deterministic independent of query ordering", () => {
  assert.equal(buildIngredientMergePlan([row("z", { created_at: null }), row("a")]).groups[0].targetId, "a");
  assert.equal(buildIngredientMergePlan([row("b"), row("a")]).groups[0].targetId, "b");
  assert.equal(buildIngredientMergePlan([row("a"), row("b")]).groups[0].targetId, "b");
  assert.equal(buildIngredientMergePlan([
    row("z", { created_at: new Date("2026-01-01T00:00:00.001Z") }),
    row("a", { created_at: new Date("2026-01-01T00:00:00.002Z") }),
  ]).groups[0].targetId, "a");
});
