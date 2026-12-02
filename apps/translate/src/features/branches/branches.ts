import { z } from "zod/v4";

export const MAIN_BRANCH = "main";

// Like git branch names: lower case parts with dots, dashes and underscores, slashes between parts.
const BRANCH_PATTERN = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/;

export const branchNameSchema = z
  .string()
  .trim()
  .min(1, "Name the branch.")
  .max(60, "Keep the name under 60 characters.")
  .regex(
    BRANCH_PATTERN,
    "Use lower case letters, digits, dots, - and _, e.g. checkout-redesign or feature/gift-cards.",
  )
  .refine((name) => name !== MAIN_BRANCH, "main is the project's own texts.");

// Null means main. The CLI, MCP and the URL all write "main" for it.
export function branchOrNull(name: string | null | undefined) {
  return !name || name === MAIN_BRANCH ? null : name;
}

// Which side a conflict keeps: the merged branch's text, or the text the target has now.
export type MergeChoice = "source" | "target";

export const mergeChoiceSchema = z.enum(["source", "target"]);

export interface MergeItem {
  key: string;
  locale: string;
  // The text both sides started from: the target's text where the source forked off, or first changed it.
  base: string | null;
  source: string | null;
  // The target's text now. Null when the target has no text, or no key.
  target: string | null;
  // "conflict": both sides changed the text since the base, to different texts.
  // "deleted": the target no longer has the key.
  // "same": the target already has the source's text. "clean": the merge writes the source's text.
  status: "clean" | "same" | "conflict" | "deleted";
}

export function isConflict(item: Pick<MergeItem, "status">) {
  return item.status === "conflict" || item.status === "deleted";
}

export function mergeItemId(key: string, locale: string) {
  return `${key}\u0000${locale}`;
}

// Main is a branch name in the URL, the CLI and MCP. Merges and forks may name it.
export const refNameSchema = z.union([
  z.literal(MAIN_BRANCH),
  branchNameSchema,
]);
