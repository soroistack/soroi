import { describe, expect, it } from "vitest";
import { layoutTree } from "~/features/branches/branch-tree";

const at = (minute: number) => new Date(2026, 11, 2, 12, minute);

function change(number: number, branch: string | null, mergedBranch?: string) {
  return { number, branch, mergedBranch: mergedBranch ?? null };
}

function branch(
  name: string,
  forkChangeNumber: number,
  options: { parentName?: string; merged?: boolean; minute?: number } = {},
) {
  return {
    name,
    parentName: options.parentName ?? null,
    forkChangeNumber,
    createdAt: at(options.minute ?? forkChangeNumber),
    mergedAt: options.merged ? at(59) : null,
  };
}

describe("layoutTree", () => {
  it("puts forks after their change and merges on the target lane", () => {
    // #1 main, spring forks, #2 on spring, #3 main, #4 merges spring into main.
    const layout = layoutTree(
      [
        change(4, null, "spring"),
        change(3, null),
        change(2, "spring"),
        change(1, null),
      ],
      [branch("spring", 1, { merged: true })],
    );
    expect(
      layout.rows.map((row) =>
        row.kind === "fork"
          ? `fork ${row.ref}@${row.lane}`
          : `#${row.change.number}@${row.lane}`,
      ),
    ).toEqual(["#4@0", "#3@0", "#2@1", "fork spring@1", "#1@0"]);
    expect(layout.merges).toEqual([{ row: 0, fromLane: 1, toLane: 0 }]);
    expect(layout.rails.find((rail) => rail.ref === "spring")).toMatchObject({
      top: 0,
      bottom: 3,
      endsBelowTop: true,
    });
    expect(layout.lanes).toBe(2);
  });

  it("reuses a lane after its branch closes and keeps open branches to the top", () => {
    const layout = layoutTree(
      [change(4, "b"), change(3, null, "a"), change(2, "a"), change(1, null)],
      [branch("a", 1, { merged: true }), branch("b", 3)],
    );
    const lanes = Object.fromEntries(
      layout.rails.map((rail) => [
        rail.ref,
        [rail.lane, rail.top, rail.bottom],
      ]),
    );
    expect(lanes).toEqual({ main: [0, 0, 5], a: [1, 2, 4], b: [1, 0, 1] });
  });

  it("forks a branch off another branch's lane", () => {
    const layout = layoutTree(
      [change(3, "child"), change(2, "spring"), change(1, null)],
      [branch("spring", 1), branch("child", 2, { parentName: "spring" })],
    );
    const fork = layout.rows.find(
      (row) => row.kind === "fork" && row.ref === "child",
    );
    expect(fork).toMatchObject({ lane: 2, parentLane: 1 });
  });

  it("starts a branch at the bottom when it forked before the oldest row shown", () => {
    const layout = layoutTree(
      [change(9, "old"), change(8, null)],
      [branch("old", 2)],
    );
    expect(layout.rails.find((rail) => rail.ref === "old")).toMatchObject({
      bottom: 1,
      openBottom: true,
    });
  });
});
