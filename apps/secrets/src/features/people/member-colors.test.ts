import type { ColoredMember } from "@soroi/suite";
import { colorsOfMembers, viewerColor } from "@soroi/suite";
import { describe, expect, it } from "vitest";

const members: ColoredMember[] = [
  { user: { id: "ann" }, color: null, joinedAt: new Date(2026, 0, 1) },
  { user: { id: "ben" }, color: "teal", joinedAt: new Date(2026, 0, 2) },
  { user: { id: "cat" }, color: null, joinedAt: new Date(2026, 0, 3) },
];

describe("colorsOfMembers", () => {
  it("keeps a picked colour and gives others different ones", () => {
    const colors = colorsOfMembers("ws-1", members);
    expect(colors.get("ben")).toBe("teal");
    expect(new Set(colors.values()).size).toBe(3);
  });
});

describe("viewerColor", () => {
  const workspaces = {
    members: (input?: { workspaceId?: string }) =>
      Promise.resolve(input?.workspaceId === "ws-1" ? members : []),
  };

  it("returns the signed-in person's colour", async () => {
    expect(await viewerColor(workspaces, "ws-1", "ben")).toBe("teal");
    expect(await viewerColor(workspaces, "ws-1", "ann")).toBe(
      colorsOfMembers("ws-1", members).get("ann"),
    );
  });

  it("returns null without a workspace or for a non-member", async () => {
    expect(await viewerColor(workspaces, null, "ann")).toBeNull();
    expect(await viewerColor(workspaces, "ws-1", "zoe")).toBeNull();
  });
});
