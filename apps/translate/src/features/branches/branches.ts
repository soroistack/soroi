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

export type MergeChoice = "branch" | "main";

export interface MergeItem {
  key: string;
  locale: string;
  // Main's text when the branch first changed it.
  base: string | null;
  branch: string | null;
  // Main's text now. Null when main has no text, or no key.
  main: string | null;
  // "conflict": main changed the text after the branch did, to something else.
  // "deleted": main deleted the key after the branch changed it.
  // "same": main already has the branch's text. "clean": the merge writes the branch's text.
  status: "clean" | "same" | "conflict" | "deleted";
}

export function isConflict(item: Pick<MergeItem, "status">) {
  return item.status === "conflict" || item.status === "deleted";
}

export function mergeItemId(key: string, locale: string) {
  return `${key}\u0000${locale}`;
}
