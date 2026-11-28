import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

export const MR_STATES = ["open", "merged", "closed"] as const;
export type MrState = (typeof MR_STATES)[number];
export type MrFilter = MrState | "all";

// blocked and checking come from GitHub or GitLab, for the pull requests of a linked repo.
export type MergeState =
  | "ok"
  | "conflict"
  | "merged"
  | "noSource"
  | "noTarget"
  | "blocked"
  | "checking";

// Webhook actions of a merge_request event.
export type MrAction = "opened" | "updated" | "closed" | "reopened" | "merged";

export const titleMessage =
  "Give the merge request a title, up to 255 characters";

export const mergeMessages: Record<MergeState, string> = {
  ok: "Ready to merge. No conflicts with the target branch.",
  conflict:
    "This branch has conflicts with the target branch. Merge the target into the source branch locally, fix them, then push.",
  merged: "The target branch already has every commit of this branch.",
  noSource: "The source branch is gone. Push it again to merge.",
  noTarget: "The target branch is gone.",
  blocked: "The original repository does not allow the merge yet.",
  checking: "Checking if this can merge. Reload in a moment.",
};

// The title for a new merge request: the commit subject of a one-commit branch, else the branch name in words.
export function defaultTitle(source: string, subjects: string[]) {
  if (subjects.length === 1 && subjects[0]) return subjects[0];
  const words = source
    .replace(/^[a-z]+\//, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type MrPageData = inferRouterOutputs<AppRouter>["mergeRequests"]["page"];
export type MrListData = inferRouterOutputs<AppRouter>["mergeRequests"]["list"];
export type MrDraft = inferRouterOutputs<AppRouter>["mergeRequests"]["draft"];
export type MrSummary = MrListData["mergeRequests"][number];
export type MrTab = "conversation" | "commits" | "changes";
