import { z } from "zod/v4";

// Dots make nesting in the JSON files: "checkout.pay" becomes { checkout: { pay } }.
const KEY_PATTERN = /^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/;

export const keySchema = z
  .string()
  .trim()
  .min(1, "Write a key.")
  .max(200, "Keep the key under 200 characters.")
  .regex(
    KEY_PATTERN,
    "Use letters, digits, _ and -, with dots between parts, e.g. checkout.pay_button.",
  );

export const localeCodeSchema = z
  .string()
  .trim()
  .regex(
    /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/,
    "Use a code like et, en or pt-BR.",
  );

// Optional. Without one, the change set gets a message from its edits (`defaultMessage`).
export const messageSchema = z.string().trim().max(500).default("");

// Rows the sheet loads at first. "Show more" adds the same again.
export const SHEET_PAGE_SIZE = 300;

export const editSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("set"),
    key: keySchema,
    locale: localeCodeSchema,
    // Null or "" clears the cell.
    value: z.string().max(20_000).nullable(),
  }),
  z.object({
    type: z.literal("createKey"),
    key: keySchema,
    description: z.string().max(2000).default(""),
  }),
  z.object({
    type: z.literal("describe"),
    key: keySchema,
    description: z.string().max(2000),
  }),
  z.object({ type: z.literal("deleteKey"), key: keySchema }),
  // On a branch: drops the branch's text, so main's text shows again.
  z.object({
    type: z.literal("revert"),
    key: keySchema,
    locale: localeCodeSchema,
  }),
  // Marks a text as still matching the key's other languages, without changing it.
  z.object({
    type: z.literal("confirm"),
    key: keySchema,
    locale: localeCodeSchema,
  }),
]);

export type Edit = z.input<typeof editSchema>;
export type ParsedEdit = z.output<typeof editSchema>;

// "a" and "a.b" cannot both exist: in nested JSON "a" would be a text and an object at once.
export function findNestingConflict(
  newKey: string,
  existing: Iterable<string>,
) {
  for (const other of existing) {
    if (other === newKey) continue;
    if (other.startsWith(`${newKey}.`) || newKey.startsWith(`${other}.`)) {
      return other;
    }
  }
  return null;
}

export const SOURCE_LABELS = {
  web: "Web",
  cli: "CLI",
  mcp: "MCP",
  overlay: "In-page editor",
} as const;

export type ChangeSourceName = keyof typeof SOURCE_LABELS;

export interface SyncCell {
  value: string | null;
  syncedAt: Date | null;
  contentChangedAt: Date | null;
}

// A text may be stale when another language's text was replaced after this one was written or checked.
// Returns, per stale language, the languages that changed since.
export function findStaleLocales(cells: Record<string, SyncCell>) {
  const stale: Record<string, string[]> = {};
  for (const [locale, cell] of Object.entries(cells)) {
    if (cell.value === null) continue;
    const since = cell.syncedAt?.getTime() ?? 0;
    const newer = Object.entries(cells)
      .filter(
        ([other, otherCell]) =>
          other !== locale &&
          otherCell.value !== null &&
          (otherCell.contentChangedAt?.getTime() ?? 0) > since,
      )
      .map(([other]) => other)
      .sort();
    if (newer.length > 0) stale[locale] = newer;
  }
  return stale;
}

function keyList(keys: string[]) {
  const shown = keys.slice(0, 3).join(", ");
  return keys.length > 3 ? `${shown} and ${keys.length - 3} more` : shown;
}

// The message of a change set that came without one, e.g. "Changed nav.cart, product.title".
export function defaultMessage(edits: Edit[]) {
  const pick = (types: Edit["type"][]) => [
    ...new Set(
      edits.filter((edit) => types.includes(edit.type)).map((edit) => edit.key),
    ),
  ];
  const added = pick(["createKey"]);
  const deleted = pick(["deleteKey"]);
  const changed = pick(["set", "revert", "describe", "confirm"]).filter(
    (key) => !added.includes(key),
  );
  const parts = [
    added.length ? `Added ${keyList(added)}` : "",
    deleted.length ? `Deleted ${keyList(deleted)}` : "",
    changed.length ? `Changed ${keyList(changed)}` : "",
  ].filter(Boolean);
  return parts.join("; ") || "Changed texts";
}
