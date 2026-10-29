import { describe, expect, it } from "vitest";
import { pickProjectForWorkspace } from "~/features/project-pool/server/project-placement";

describe("pickProjectForWorkspace", () => {
  it("returns null when there are no projects", () => {
    expect(pickProjectForWorkspace([])).toBeNull();
  });

  it("returns null when every project is full", () => {
    expect(
      pickProjectForWorkspace([
        { id: "a", maxWorkspaces: 2, workspaceCount: 2 },
        { id: "b", maxWorkspaces: 1, workspaceCount: 3 },
      ]),
    ).toBeNull();
  });

  it("picks the project with the lowest fill ratio", () => {
    const picked = pickProjectForWorkspace([
      { id: "a", maxWorkspaces: 10, workspaceCount: 5 },
      { id: "b", maxWorkspaces: 100, workspaceCount: 20 },
      { id: "c", maxWorkspaces: 4, workspaceCount: 1 },
    ]);
    expect(picked?.id).toBe("b");
  });

  it("skips full projects even when they are large", () => {
    const picked = pickProjectForWorkspace([
      { id: "a", maxWorkspaces: 50, workspaceCount: 50 },
      { id: "b", maxWorkspaces: 5, workspaceCount: 4 },
    ]);
    expect(picked?.id).toBe("b");
  });

  it("breaks ties by free slots, then by ID", () => {
    expect(
      pickProjectForWorkspace([
        { id: "a", maxWorkspaces: 10, workspaceCount: 0 },
        { id: "b", maxWorkspaces: 20, workspaceCount: 0 },
      ])?.id,
    ).toBe("b");
    expect(
      pickProjectForWorkspace([
        { id: "b", maxWorkspaces: 10, workspaceCount: 0 },
        { id: "a", maxWorkspaces: 10, workspaceCount: 0 },
      ])?.id,
    ).toBe("a");
  });
});
