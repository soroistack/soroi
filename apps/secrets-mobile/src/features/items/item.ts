import type { ItemData, ItemField, ItemKind } from "@soroi/secrets-crypto";

export const KIND_LABELS: Record<ItemKind, string> = {
  login: "Login",
  api_key: "API key",
  env: "Env file",
  note: "Note",
};

/** The main secret field of each kind, as in apps/secrets item-kinds.ts. Copy and `secret://` refs use it. */
export const MAIN_FIELD: Record<
  ItemKind,
  { id: string; label: string; multiline: boolean }
> = {
  login: { id: "password", label: "Password", multiline: false },
  api_key: { id: "key", label: "Key", multiline: false },
  env: { id: "env", label: "Contents", multiline: true },
  note: { id: "text", label: "Text", multiline: true },
};

/** The fields a new item starts with, per kind (SPEC.md "Item box"). */
export function blankItem(kind: ItemKind): ItemData {
  const main = MAIN_FIELD[kind];
  return {
    kind,
    name: "",
    urls: [],
    username: "",
    fields: [{ id: main.id, label: main.label, type: "secret", value: "" }],
    notes: "",
    tags: [],
  };
}

export function isMultiline(kind: ItemKind, field: ItemField) {
  return (
    MAIN_FIELD[kind]?.multiline === true && MAIN_FIELD[kind].id === field.id
  );
}

/** Fills missing keys, so an item from a newer or sloppier client still renders. Unknown keys stay. */
export function normalizeItem(raw: Partial<ItemData>): ItemData {
  return {
    ...raw,
    kind: raw.kind ?? "login",
    name: raw.name ?? "",
    urls: Array.isArray(raw.urls) ? raw.urls : [],
    username: raw.username ?? "",
    fields: Array.isArray(raw.fields) ? raw.fields : [],
    notes: raw.notes ?? "",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
  };
}

/** The main secret: what Copy on a row puts on the clipboard. */
export function mainSecret(item: ItemData) {
  const id = MAIN_FIELD[item.kind]?.id;
  return (
    item.fields.find((field) => field.id === id) ??
    item.fields.find((field) => field.id === "password") ??
    item.fields.find((field) => field.type === "secret")
  );
}

const isSecret = (field: ItemField) =>
  field.type === "secret" || field.type === "totp";

/** True when a secret or one-time code changed. The server stamps valueChangedAt for the rotation list. */
export function valueChanged(before: ItemData | null, after: ItemData) {
  const values = (item: ItemData | null) =>
    new Map((item?.fields ?? []).filter(isSecret).map((f) => [f.id, f.value]));
  const a = values(before);
  const b = values(after);
  if (a.size !== b.size) return true;
  for (const [id, value] of b) if (a.get(id) !== value) return true;
  return false;
}

export function siteOf(url: string) {
  const full = url.includes("://") ? url : `https://${url}`;
  const match = /^[a-z][\w+.-]*:\/\/([^/?#:]+)/i.exec(full);
  return (match?.[1] ?? url).toLowerCase().replace(/^www\./, "");
}

/** Matches name, username, sites and tags. Every word of the query must match somewhere. */
export function matchesQuery(item: ItemData, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = [
    item.name,
    item.username,
    ...item.urls,
    ...item.urls.map(siteOf),
    ...item.tags,
  ]
    .join(" ")
    .toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export function newFieldId(fields: ItemField[], label: string) {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "field";
  let id = base;
  for (let n = 2; fields.some((field) => field.id === id); n++) {
    id = `${base}_${n}`;
  }
  return id;
}
