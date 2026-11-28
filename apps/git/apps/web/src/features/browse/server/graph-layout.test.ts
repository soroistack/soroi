import type { Commit } from "~/features/browse/browse";
import type { GraphRow } from "~/features/browse/graph";
import { describe, expect, test } from "vitest";
import { layout, MAX_LANES } from "~/features/browse/server/graph-layout";

const commit = (sha: string, ...parents: string[]): Commit => ({
  sha,
  parents,
  authorName: "",
  authorEmail: "",
  authorDate: 0,
  subject: "",
});

const cols = (rows: GraphRow[]) => rows.map((r) => r.col);

const hasLine = (
  r: GraphRow | undefined,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
) =>
  !!r?.lines.some(
    (l) => l.x1 === x1 && l.y1 === y1 && l.x2 === x2 && l.y2 === y2,
  );

// The Go server's layout tests, so the graph looks the same.
describe("layout", () => {
  test("a branch and its merge", () => {
    const rows = layout(
      [
        commit("m", "c", "f"),
        commit("f", "b"),
        commit("c", "b"),
        commit("b", "a"),
        commit("a"),
      ],
      "",
    );
    expect(cols(rows)).toEqual([0, 1, 0, 0, 0]);
    const [m, f, c, b, a] = rows;
    expect(hasLine(m, 0, 1, 0, 2) && hasLine(m, 0, 1, 1, 2)).toBe(true);
    expect(m?.lines).toHaveLength(2);
    expect(m?.lines[1]?.color).not.toBe(m?.color);
    expect(hasLine(f, 0, 0, 0, 2) && hasLine(f, 1, 0, 1, 1)).toBe(true);
    expect(f?.color).toBe(m?.lines[1]?.color);
    expect(hasLine(c, 1, 0, 1, 2)).toBe(true);
    expect(c?.color).toBe(m?.color);
    // The fork point joins both lanes.
    expect(hasLine(b, 0, 0, 0, 1) && hasLine(b, 1, 0, 0, 1)).toBe(true);
    expect(a?.lines).toHaveLength(1);
    expect(hasLine(a, 0, 0, 0, 1)).toBe(true);
  });

  test("keeps lane 0 for the default branch", () => {
    const rows = layout(
      [
        commit("f2", "f1"),
        commit("f1", "m1"),
        commit("m1", "m0"),
        commit("m0"),
      ],
      "m1",
    );
    expect(cols(rows)).toEqual([1, 1, 0, 0]);
    for (const l of rows[0]?.lines ?? []) {
      expect(l.x1).not.toBe(0);
      expect(l.x2).not.toBe(0);
    }
    expect(hasLine(rows[2], 1, 0, 0, 1)).toBe(true);
  });

  test("reuses lanes for many short branches", () => {
    const commits: Commit[] = [];
    for (let i = 50; i > 0; i--)
      commits.push(
        commit(`m${i}`, `m${i - 1}`, `f${i}`),
        commit(`f${i}`, `m${i - 1}`),
      );
    commits.push(commit("m0"));
    for (const r of layout(commits, "m50"))
      for (const l of r.lines) {
        expect(l.x1).toBeLessThanOrEqual(1);
        expect(l.x2).toBeLessThanOrEqual(1);
      }
  });

  test("caps the width", () => {
    const commits = Array.from({ length: 20 }, (_, i) =>
      commit(`t${i}`, "root"),
    );
    commits.push(commit("root"));
    const rows = layout(commits, "");
    for (const r of rows) {
      expect(r.col).toBeLessThan(MAX_LANES);
      for (const l of r.lines) {
        expect(l.x1).toBeLessThan(MAX_LANES);
        expect(l.x2).toBeLessThan(MAX_LANES);
      }
    }
    expect(rows[19]?.col).toBe(MAX_LANES - 1);
  });
});
