import { createHash } from "node:crypto";

export type IngredientRow = Record<string, unknown> & { id: string; name: string };

function stable(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => [key, stable(item)]));
  }
  return value;
}

export const ingredientVersion = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");

export function buildIngredientMergePlan(rows: IngredientRow[]) {
  const buckets = new Map<string, IngredientRow[]>();
  for (const row of rows) {
    // Never reassign across units without an explicit quantity conversion.
    const key = JSON.stringify([row.name.trim().toLowerCase(), row.unit]);
    const bucket = buckets.get(key) ?? [];
    bucket.push(row);
    buckets.set(key, bucket);
  }
  const groups = Array.from(buckets.values()).filter(group => group.length > 1).map(group => {
    const timestamp = (row: IngredientRow) => {
      const time = row.created_at instanceof Date ? row.created_at.getTime()
        : row.created_at == null ? NaN : new Date(String(row.created_at)).getTime();
      return Number.isFinite(time) ? time : -Infinity;
    };
    group.sort((a, b) => {
      const first = timestamp(a), second = timestamp(b);
      return (first === second ? 0 : first > second ? -1 : 1) || b.id.localeCompare(a.id);
    });
    return {
      name: group[0].name, unit: String(group[0].unit), targetId: group[0].id,
      sourceIds: group.slice(1).map(row => row.id),
      kept: group[0], discarded: group.slice(1),
    };
  }).sort((a, b) => a.targetId.localeCompare(b.targetId));
  const involved = new Set(groups.flatMap(group => [group.targetId, ...group.sourceIds]));
  const removed = new Set(groups.flatMap(group => group.sourceIds));
  const remaining = rows.filter(row => !removed.has(row.id));
  const counts = new Map<string, number>();
  for (const row of remaining) {
    const name = row.name.trim().toLowerCase();
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return {
    groups,
    removedCount: removed.size,
    manualIds: remaining.filter(row => (counts.get(row.name.trim().toLowerCase()) ?? 0) > 1).map(row => row.id),
    version: ingredientVersion({ rule: "same-name-unit-newest-v1", rows: rows.filter(row => involved.has(row.id)).sort((a, b) => a.id.localeCompare(b.id)) }),
  };
}
