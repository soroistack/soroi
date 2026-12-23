import type { ItemData, ItemField } from "@soroi/secrets-crypto";

// SPEC.md "Conflicts": the client merges per field, and the newer updatedAt wins a field both sides changed.
// A three-way merge against the version both sides started from finds which side changed what.

type Side = { data: ItemData; updatedAt: string };

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

function pick<T>(
  base: T | undefined,
  local: T | undefined,
  remote: T | undefined,
  localWins: boolean,
) {
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;
  return localWins ? local : remote;
}

export function mergeItems(
  base: ItemData | null,
  local: Side,
  remote: Side,
): ItemData {
  const localWins = Date.parse(local.updatedAt) > Date.parse(remote.updatedAt);
  const out: Record<string, unknown> = {};
  const keys = new Set([
    ...Object.keys(base ?? {}),
    ...Object.keys(local.data),
    ...Object.keys(remote.data),
  ]);
  for (const key of keys) {
    if (key === "fields") continue;
    const value = pick(
      (base as Record<string, unknown> | null)?.[key],
      (local.data as Record<string, unknown>)[key],
      (remote.data as Record<string, unknown>)[key],
      localWins,
    );
    if (value !== undefined) out[key] = value;
  }
  out.fields = mergeFields(
    base?.fields ?? [],
    local.data.fields,
    remote.data.fields,
    localWins,
  );
  return out as ItemData;
}

function mergeFields(
  base: ItemField[],
  local: ItemField[],
  remote: ItemField[],
  localWins: boolean,
) {
  const byId = (list: ItemField[]) => new Map(list.map((f) => [f.id, f]));
  const b = byId(base);
  const l = byId(local);
  const r = byId(remote);
  // Remote order first, then fields only the phone added, in its order.
  const order = [
    ...remote.map((f) => f.id),
    ...local.map((f) => f.id).filter((id) => !r.has(id)),
  ];
  const merged: ItemField[] = [];
  for (const id of order) {
    const field = pick(b.get(id), l.get(id), r.get(id), localWins);
    if (field) merged.push(field);
  }
  return merged;
}
