import { MAIN_BRANCH } from "~/features/branches/branches";

// Lane colors: main takes the accent, branches cycle through the rest. Rows color their branch labels the same.
const LANE_COLORS = [
  "var(--color-accent)",
  "var(--color-plasma)",
  "var(--color-warn)",
  "var(--color-add)",
  "var(--color-fg-muted)",
];

export function laneColor(lane: number) {
  return lane === 0
    ? LANE_COLORS[0]
    : LANE_COLORS[1 + ((lane - 1) % (LANE_COLORS.length - 1))];
}

export interface TreeChange {
  number: number;
  // Null is main.
  branch: string | null;
  mergedBranch: string | null;
}

export interface TreeBranch {
  name: string;
  parentName: string | null;
  forkChangeNumber: number;
  createdAt: Date;
  mergedAt: Date | null;
}

export type TreeRow<C extends TreeChange, B extends TreeBranch> =
  | { kind: "change"; ref: string; lane: number; change: C }
  | { kind: "fork"; ref: string; lane: number; branch: B; parentLane: number };

export interface TreeRail {
  ref: string;
  lane: number;
  // Row indexes, newest first: `top` <= `bottom`.
  top: number;
  bottom: number;
  // The line leaves the window at the bottom: the branch forked before the oldest row shown.
  openBottom: boolean;
  // The line ends below the top row's node: the ref closed by a merge there, into another lane.
  endsBelowTop: boolean;
}

export interface TreeMerge {
  row: number;
  fromLane: number;
  toLane: number;
}

export interface TreeLayout<C extends TreeChange, B extends TreeBranch> {
  rows: TreeRow<C, B>[];
  rails: TreeRail[];
  merges: TreeMerge[];
  lanes: number;
}

// Lays out change sets and branch forks like a git log graph: newest row first, main in lane 0,
// one lane per branch while it lives. Lanes free up after a branch closes, so the graph stays narrow.
export function layoutTree<C extends TreeChange, B extends TreeBranch>(
  changes: C[],
  branches: B[],
): TreeLayout<C, B> {
  const oldest = changes.length
    ? Math.min(...changes.map((change) => change.number))
    : 0;
  type Event =
    | { at: number; order: number; kind: "change"; change: C }
    | { at: number; order: number; kind: "fork"; branch: B };
  const events: Event[] = [
    ...changes.map((change) => ({
      at: change.number,
      order: 0,
      kind: "change" as const,
      change,
    })),
    // A fork sits right after the change it started from.
    ...branches
      .filter((branch) => branch.forkChangeNumber >= oldest - 1)
      .map((branch) => ({
        at: branch.forkChangeNumber + 0.5,
        order: branch.createdAt.getTime(),
        kind: "fork" as const,
        branch,
      })),
  ].sort((a, b) => a.at - b.at || a.order - b.order);

  const refOf = (event: Event) =>
    event.kind === "fork"
      ? event.branch.name
      : (event.change.branch ?? MAIN_BRANCH);
  const byName = new Map(branches.map((branch) => [branch.name, branch]));
  const last = events.length - 1;

  // Oldest-first index span per branch.
  const spans = new Map<
    string,
    { start: number; end: number; own: Set<number> }
  >();
  function touch(ref: string, index: number, own: boolean) {
    if (ref === MAIN_BRANCH) return;
    const span = spans.get(ref) ?? { start: index, end: index, own: new Set() };
    span.start = Math.min(span.start, index);
    span.end = Math.max(span.end, index);
    if (own) span.own.add(index);
    spans.set(ref, span);
  }
  events.forEach((event, index) => {
    touch(refOf(event), index, true);
    if (event.kind === "change" && event.change.mergedBranch)
      touch(event.change.mergedBranch, index, false);
  });
  for (const [ref, span] of spans) {
    const branch = byName.get(ref);
    // Open branches reach the newest row. Closed and deleted ones end at their last row.
    if (branch && !branch.mergedAt) span.end = last;
    // A branch that forked before the window starts at its bottom.
    if (branch && branch.forkChangeNumber < oldest - 1) span.start = 0;
  }

  const lanes = new Map<string, number>([[MAIN_BRANCH, 0]]);
  const free: number[] = [];
  let width = 1;
  const order = [...spans].sort((a, b) => a[1].start - b[1].start);
  events.forEach((_, index) => {
    for (const [ref, span] of order) {
      if (span.start !== index) continue;
      free.sort((a, b) => a - b);
      const lane = free.shift() ?? width++;
      lanes.set(ref, lane);
    }
    for (const [ref, span] of order) {
      if (span.end === index) free.push(lanes.get(ref) ?? 0);
    }
  });

  // Newest first from here on.
  const flip = (index: number) => last - index;
  const laneOf = (ref: string | null) => lanes.get(ref ?? MAIN_BRANCH) ?? 0;
  const rows: TreeRow<C, B>[] = events
    .map((event): TreeRow<C, B> => {
      const ref = refOf(event);
      return event.kind === "fork"
        ? {
            kind: "fork",
            ref,
            lane: laneOf(ref),
            branch: event.branch,
            parentLane: laneOf(event.branch.parentName),
          }
        : { kind: "change", ref, lane: laneOf(ref), change: event.change };
    })
    .reverse();

  const rails: TreeRail[] = [
    {
      ref: MAIN_BRANCH,
      lane: 0,
      top: 0,
      bottom: Math.max(last, 0),
      openBottom: oldest > 1,
      endsBelowTop: false,
    },
    ...[...spans].map(([ref, span]) => {
      const branch = byName.get(ref);
      return {
        ref,
        lane: laneOf(ref),
        top: flip(span.end),
        bottom: flip(span.start),
        openBottom: !!branch && branch.forkChangeNumber < oldest - 1,
        endsBelowTop: !span.own.has(span.end),
      };
    }),
  ];

  const merges: TreeMerge[] = rows.flatMap((row, index) =>
    row.kind === "change" && row.change.mergedBranch
      ? [
          {
            row: index,
            fromLane: laneOf(row.change.mergedBranch),
            toLane: row.lane,
          },
        ]
      : [],
  );

  return { rows, rails, merges, lanes: width };
}
