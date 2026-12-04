import { describe, expect, it } from "vitest";
import { findProblems } from "~/features/cleanup/problems";

const at = (time: string) => new Date(`2026-12-01T${time}:00Z`);
const item = (
  id: string,
  start: string,
  end: string | null,
  extra: { userId?: string; projectId?: string | null } = {},
) => ({
  id,
  userId: extra.userId ?? "mari",
  projectId: extra.projectId === undefined ? "p" : extra.projectId,
  description: "",
  startedAt: at(start),
  endedAt: end ? at(end) : null,
});

describe("findProblems", () => {
  it("finds overlaps of one person only", () => {
    const found = findProblems(
      [
        item("a", "09:00", "11:00"),
        item("b", "10:30", "12:00"),
        item("c", "12:00", "13:00"),
        item("d", "10:00", "11:00", { userId: "jaan" }),
      ],
      at("18:00"),
    );
    expect(found.get("a")).toEqual({ kinds: ["overlap"], overlapsWith: ["b"] });
    expect(found.get("b")?.overlapsWith).toEqual(["a"]);
    expect(found.has("c")).toBe(false);
    expect(found.has("d")).toBe(false);
  });

  it("flags long, short and project-less entries and a timer left running", () => {
    const found = findProblems(
      [
        item("long", "00:00", "11:00", { userId: "a" }),
        item("short", "12:00", "12:00", { userId: "b" }),
        item("loose", "13:00", "14:00", { userId: "c", projectId: null }),
        item("running", "01:00", null, { userId: "d" }),
      ],
      at("23:00"),
    );
    expect(found.get("long")?.kinds).toContain("long");
    expect(found.get("short")?.kinds).toEqual(["short"]);
    expect(found.get("loose")?.kinds).toEqual(["noProject"]);
    expect(found.get("running")?.kinds).toContain("long");
  });
});
