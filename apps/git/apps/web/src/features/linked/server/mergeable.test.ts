import { describe, expect, test } from "vitest";
import {
  githubMergeable,
  gitlabMergeable,
} from "~/features/linked/server/mergeable";

describe("githubMergeable", () => {
  test("maps mergeable_state", () => {
    expect(githubMergeable({ mergeable_state: "clean" }).state).toBe("ok");
    expect(githubMergeable({ mergeable_state: "dirty" }).state).toBe(
      "conflict",
    );
    expect(githubMergeable({ mergeable: false }).state).toBe("conflict");
    expect(githubMergeable({ mergeable_state: "blocked" })).toEqual({
      state: "blocked",
      message:
        "GitHub blocks the merge. A required review or check is missing.",
    });
    expect(githubMergeable({ mergeable_state: "unknown" }).state).toBe(
      "checking",
    );
    expect(githubMergeable({ mergeable_state: "draft" }).state).toBe("blocked");
  });
});

describe("gitlabMergeable", () => {
  test("maps detailed_merge_status, and merge_status on old servers", () => {
    expect(gitlabMergeable({ detailed_merge_status: "mergeable" }).state).toBe(
      "ok",
    );
    expect(gitlabMergeable({ detailed_merge_status: "conflict" }).state).toBe(
      "conflict",
    );
    expect(
      gitlabMergeable({ detailed_merge_status: "not_approved" }).message,
    ).toBe("GitLab needs more approvals before the merge.");
    expect(
      gitlabMergeable({ detailed_merge_status: "jira_association_missing" })
        .state,
    ).toBe("blocked");
    expect(gitlabMergeable({ merge_status: "can_be_merged" }).state).toBe("ok");
    expect(gitlabMergeable({ has_conflicts: true }).state).toBe("conflict");
    expect(gitlabMergeable({}).state).toBe("checking");
  });
});
