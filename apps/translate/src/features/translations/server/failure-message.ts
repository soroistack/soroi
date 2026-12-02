import type { ApplyFailure } from "~/features/translations/server/apply-changes";

type Failure =
  | ApplyFailure
  | { ok: false; reason: "unknown_branch" | "merged"; branch: string };

// One wording for the web, the API and MCP.
export function failureMessage(failure: Failure) {
  switch (failure.reason) {
    case "invalid":
      return failure.message;
    case "unknown_locale":
      return `The project has no language "${failure.locale}". Add it in Settings first.`;
    case "unknown_key":
      return `Key "${failure.key}" does not exist.`;
    case "key_exists":
      return `Key "${failure.key}" already exists.`;
    case "nesting_conflict":
      return `Key "${failure.key}" clashes with "${failure.other}": one key cannot be a text and a group of texts at once.`;
    case "unknown_branch":
      return `Branch "${failure.branch}" does not exist. Create it first.`;
    case "merged":
      return `Branch "${failure.branch}" is merged. Create a new branch for more changes.`;
  }
}
