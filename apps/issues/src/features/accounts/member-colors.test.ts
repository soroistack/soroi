import type { MemberColorSource } from "@soroi/suite";
import { assignMemberColors, memberColors } from "@soroi/suite";
import { describe, expect, it } from "vitest";

const people = (count: number): MemberColorSource[] =>
  Array.from({ length: count }, (_, i) => ({
    userId: `user-${i}`,
    color: null,
    joinedAt: new Date(2026, 0, i + 1),
  }));

describe("assignMemberColors", () => {
  it("gives ten members ten different colours", () => {
    const colors = assignMemberColors("ws-1", people(10));
    expect(new Set(colors.values()).size).toBe(memberColors.length);
  });

  it("keeps a picked colour and moves automatic members off it", () => {
    const members = people(3);
    const taken = assignMemberColors("ws-1", members).get("user-0");
    const picked = members.map((member) =>
      member.userId === "user-1"
        ? { ...member, color: taken ?? "rose" }
        : member,
    );
    const colors = assignMemberColors("ws-1", picked);
    expect(colors.get("user-1")).toBe(taken);
    expect(colors.get("user-0")).not.toBe(taken);
    expect(new Set(colors.values()).size).toBe(3);
  });

  it("gives the same person the same colour on every call", () => {
    expect(assignMemberColors("ws-1", people(4))).toEqual(
      assignMemberColors("ws-1", [...people(4)].reverse()),
    );
  });

  it("ignores a stored value that is not a palette colour", () => {
    const colors = assignMemberColors(
      "ws-1",
      people(1).map((member) => ({ ...member, color: "plaid" })),
    );
    expect(memberColors.map((c) => c.id)).toContain(colors.get("user-0"));
  });
});
