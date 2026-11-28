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

export const messageSchema = z
  .string()
  .trim()
  .min(3, "Say why, e.g. Fix typo on checkout, task ABC-42.")
  .max(500);

export const draftGroupSchema = z.string().trim().min(1).max(80);

export const DEFAULT_DRAFT_GROUP = "Next release";

// Rows the sheet loads at first. "Show more" adds the same again.
export const SHEET_PAGE_SIZE = 300;

export const editSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("set"),
    key: keySchema,
    locale: localeCodeSchema,
    // Null or "" clears the cell.
    value: z.string().max(20_000).nullable(),
    draft: z.boolean().default(false),
    draftGroup: draftGroupSchema.optional(),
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
  z.object({
    type: z.literal("discardDraft"),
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
