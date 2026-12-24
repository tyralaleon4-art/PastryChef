import { strict as assert } from "node:assert";
import { test } from "node:test";
import { findSimilarIngredients, normalizeIngredientText, type IngredientCandidate } from "./ingredient-similarity";

const catalog: IngredientCandidate[] = [
  { id: "a", name: "Mąka pszenna", unit: "kg", supplier: "Młyn" },
  { id: "b", name: "Maka PSZENNA", unit: "g", supplier: "Inny młyn" },
  { id: "c", name: "Mąka pszenna typ 500", unit: "kg", supplier: "Młyn" },
  { id: "d", name: "Czekolada mleczna", unit: "kg", supplier: null },
];

test("normalizes Polish accents, spaces, punctuation and case", () => {
  assert.equal(normalizeIngredientText("  MĄKA--ŁÓDZKA  "), "maka lodzka");
});

test("ranks matching unit and supplier first among identical names", () => {
  const matches = findSimilarIngredients(catalog, { name: "maka pszenna", unit: "kg", supplier: "mlyn" });
  assert.equal(matches[0].id, "a");
  const different = matches.find(item => item.id === "b")!;
  assert.equal(different.sameUnit, false);
  assert.equal(different.sameSupplier, false);
  assert.equal(different.exactName, true);
  assert.deepEqual(matches.map(item => item.id), ["a", "b"]);
});

test("does not suggest the ingredient being edited", () => {
  assert.deepEqual(findSimilarIngredients(catalog, {
    name: "Mąka pszenna", unit: "kg", excludeId: "a",
  }).map(item => item.id), ["b"]);
});

test("rejects spelling errors and partial names", () => {
  for (const name of ["Czekolda mleczna", "czekolada", "Mąka pszenna typ 501"]) {
    assert.deepEqual(findSimilarIngredients(catalog, { name, unit: "kg" }), []);
  }
});

test("only matches identical normalized names, not shared words", () => {
  const match = (name: string, existing: string) => findSimilarIngredients(
    [{ id: "test", name: existing, unit: "kg", supplier: null }], { name, unit: "kg" },
  );
  assert.deepEqual(match("masło 82%", "masło kakaowe"), []);
  assert.deepEqual(match("barwnik czerwony wiśnia", "wiśnia mrożona"), []);
  assert.equal(match("Masło 82%", "maslo 82%")[0]?.exactName, true);
});

test("ignores short, empty and unrelated names even with identical supplier and unit", () => {
  for (const name of ["", " ", "m", "--", "Truskawki"]) {
    assert.deepEqual(findSimilarIngredients(catalog, { name, unit: "kg", supplier: "Młyn" }), []);
  }
});

test("handles missing suppliers, caps suggestions and exposes only catalog fields", () => {
  const many = Array.from({ length: 10 }, (_, i) => ({
    id: String(i), name: "Cukier", unit: "kg", supplier: null,
  }));
  const matches = findSimilarIngredients(many, { name: "cukier", unit: "kg" });
  assert.equal(matches.length, 6);
  assert.equal(matches[0].sameSupplier, true);
  assert.deepEqual(Object.keys(matches[0]).sort(),
    ["id", "name", "unit", "supplier", "sameUnit", "sameSupplier", "exactName"].sort());
});
