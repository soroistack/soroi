import type { Commit, Hunk } from "~/features/browse/browse";
import type { GraphRef } from "~/features/browse/graph";
import { layout } from "~/features/browse/server/graph-layout";

export const DEMO_REPO = { namespace: "vosu", name: "booking" };
export const DEMO_FILE = "src/hours.ts";
export const DEMO_BRANCH = "sunday-hours";

export const sundayHunk = (closes: 22 | 24): Hunk => ({
  header: "@@ -8,5 +8,5 @@ export const openingHours = {",
  lines: [
    { k: " ", o: 8, n: 8, t: "  friday: { from: 14, to: 23 }," },
    { k: " ", o: 9, n: 9, t: "  saturday: { from: 10, to: 23 }," },
    { k: "-", o: 10, t: "  sunday: { from: 12, to: 20 }," },
    { k: "+", n: 10, t: `  sunday: { from: 12, to: ${closes} },` },
    { k: " ", o: 11, n: 11, t: "};" },
  ],
});

const commit = (
  sha: string,
  parents: string[],
  authorName: string,
  subject: string,
): Commit => ({
  sha,
  parents,
  authorName,
  authorEmail: "",
  authorDate: 0,
  subject,
});

const HOURS = commit("e41b07a", ["5c9d210"], "mari", "Open on Sundays");
const CLOSE = commit("b81e07d", ["e41b07a"], "mari", "Close at 22 on Sundays");
const MAIN = [
  commit("5c9d210", ["77af3e2"], "jaan", "Show the sauna by the lake"),
  commit("77af3e2", ["0d4c8b1"], "liis", "Send the code for the door"),
];
const MERGE = commit(
  "9f20c6e",
  ["5c9d210", "b81e07d"],
  "mari",
  "Merge branch 'sunday-hours'",
);
const SQUASHED = commit("c3a7715", ["5c9d210"], "mari", "Open on Sundays");

export type DemoMerge = "open" | "merged" | "squashed";

const COMMITS: Record<DemoMerge, Commit[]> = {
  open: [CLOSE, HOURS, ...MAIN],
  merged: [MERGE, CLOSE, HOURS, ...MAIN],
  squashed: [SQUASHED, ...MAIN],
};

const REFS: Record<DemoMerge, Record<string, GraphRef[]>> = {
  open: {
    b81e07d: [{ name: DEMO_BRANCH, kind: "branch" }],
    "5c9d210": [{ name: "main", kind: "branch", isDefault: true }],
  },
  merged: { "9f20c6e": [{ name: "main", kind: "branch", isDefault: true }] },
  squashed: { c3a7715: [{ name: "main", kind: "branch", isDefault: true }] },
};

export function demoGraph(state: DemoMerge) {
  const reserve = Object.keys(REFS[state]).find((sha) =>
    REFS[state][sha]?.some((ref) => ref.isDefault),
  );
  return {
    rows: layout(COMMITS[state], reserve ?? ""),
    refs: REFS[state],
    lanes: state === "squashed" ? 1 : 2,
  };
}
