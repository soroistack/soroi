import { describe, expect, it } from "vitest";
import { issueRefsIn, stateAfter } from "~/features/git/git";

describe("issueRefsIn", () => {
  it("finds team issue ids in branch names and titles", () => {
    expect(
      issueRefsIn(
        ["kaarel/web-12-fix-login", "feat: add cart (WEB-12) and APP-3"],
        ["WEB", "APP"],
      ),
    ).toEqual(["WEB-12", "APP-3"]);
  });

  it("skips ids of keys the workspace does not have", () => {
    expect(issueRefsIn(["fix utf-8 in feat/web-x-2"], ["WEB"])).toEqual([]);
  });
});

describe("stateAfter", () => {
  const states = [
    { id: "todo", kind: "unstarted" as const },
    { id: "progress", kind: "started" as const },
    { id: "review", kind: "started" as const },
    { id: "done", kind: "completed" as const },
  ];

  it("moves opened to the last started status and merged to done", () => {
    const todo = { id: "todo", kind: "unstarted" as const };
    expect(stateAfter("opened", todo, states)).toBe("review");
    expect(stateAfter("merged", todo, states)).toBe("done");
    expect(stateAfter("updated", todo, states)).toBeNull();
  });

  it("never moves a closed issue back", () => {
    expect(
      stateAfter("reopened", { id: "done", kind: "completed" }, states),
    ).toBeNull();
  });
});
