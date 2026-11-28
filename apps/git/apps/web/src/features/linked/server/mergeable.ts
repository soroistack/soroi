import type { LinkedMergeState } from "~/features/linked/server/provider";

// What the merge box says for a pull request on GitHub or a merge request on GitLab.

// GitHub works out mergeable_state in the background, so a fresh pull request can be "unknown".
export function githubMergeable(p: {
  mergeable?: boolean | null;
  mergeable_state?: string;
  draft?: boolean;
}): {
  state: LinkedMergeState;
  message: string;
} {
  const s = p.mergeable_state ?? "";
  if (s === "dirty" || p.mergeable === false)
    return { state: "conflict", message: "" };
  if (s === "clean" || s === "has_hooks") return { state: "ok", message: "" };
  if (s === "unstable")
    return {
      state: "ok",
      message: "Some checks on GitHub failed, but GitHub allows the merge.",
    };
  if (s === "blocked")
    return {
      state: "blocked",
      message:
        "GitHub blocks the merge. A required review or check is missing.",
    };
  if (s === "behind")
    return {
      state: "blocked",
      message:
        "GitHub requires the branch to be up to date with the target branch.",
    };
  if (s === "draft" || p.draft)
    return {
      state: "blocked",
      message: "This pull request is a draft on GitHub.",
    };
  return {
    state: "checking",
    message: "GitHub is still checking if this can merge. Reload in a moment.",
  };
}

const blocked = (message: string) => ({ state: "blocked" as const, message });

// Maps detailed_merge_status. Older GitLab versions only send merge_status.
export function gitlabMergeable(m: {
  detailed_merge_status?: string;
  merge_status?: string;
  has_conflicts?: boolean;
}): { state: LinkedMergeState; message: string } {
  const checking = {
    state: "checking" as const,
    message: "GitLab is still checking if this can merge. Reload in a moment.",
  };
  switch (m.detailed_merge_status ?? "") {
    case "mergeable":
      return { state: "ok", message: "" };
    case "conflict":
    case "broken_status":
      return { state: "conflict", message: "" };
    case "checking":
    case "unchecked":
    case "preparing":
    case "approvals_syncing":
      return checking;
    case "not_approved":
      return blocked("GitLab needs more approvals before the merge.");
    case "draft_status":
      return blocked("This merge request is a draft on GitLab.");
    case "ci_must_pass":
    case "ci_still_running":
      return blocked("GitLab waits for the pipeline to pass.");
    case "discussions_not_resolved":
      return blocked("Resolve all threads on GitLab first.");
    case "need_rebase":
      return blocked("GitLab requires a rebase onto the target branch.");
    case "":
      break;
    default:
      return blocked(
        `GitLab does not allow the merge yet (${m.detailed_merge_status}).`,
      );
  }
  if (m.has_conflicts || m.merge_status === "cannot_be_merged")
    return { state: "conflict", message: "" };
  if (m.merge_status === "can_be_merged") return { state: "ok", message: "" };
  return checking;
}
