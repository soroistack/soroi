import { describe, expect, it } from "vitest";
import {
  branchOf,
  commitTitle,
  issueRefsIn,
  sortBranches,
} from "~/features/git/git";

describe("issueRefsIn", () => {
  it("finds team issue ids in a commit subject", () => {
    expect(
      issueRefsIn("feat: add cart (WEB-12) and app-3", ["WEB", "APP"]),
    ).toEqual(["WEB-12", "APP-3"]);
  });

  it("skips ids of keys the workspace does not have", () => {
    expect(issueRefsIn("fix: read utf-8 files", ["WEB"])).toEqual([]);
  });
});

describe("commitTitle", () => {
  it("splits a conventional commit and drops the issue id", () => {
    expect(commitTitle("feat(cart)!: add totals (WEB-12)")).toEqual({
      type: "feat",
      summary: "add totals",
    });
  });

  it("keeps other subjects as they are", () => {
    expect(commitTitle("WEB-12: Fix login")).toEqual({
      type: null,
      summary: "WEB-12: Fix login",
    });
  });
});

describe("branches", () => {
  it("reads branch refs and puts main first", () => {
    expect(branchOf("refs/heads/kaarel/web-12")).toBe("kaarel/web-12");
    expect(branchOf("refs/tags/v1.0.0")).toBeNull();
    expect(sortBranches(["staging", "main", "staging"])).toEqual([
      "main",
      "staging",
    ]);
  });
});
