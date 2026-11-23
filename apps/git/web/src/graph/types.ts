import type { Commit } from "../app/types";

// GraphLine is one stroke in a row. Y is in half rows: 0 is the top edge, 1 the dot, 2 the bottom edge.
export type GraphLine = { x1: number; y1: number; x2: number; y2: number; color: number };
export type GraphRow = Commit & { col: number; color: number; lines: GraphLine[] };
export type GraphRef = { name: string; kind: "branch" | "tag"; isDefault?: boolean };

export type GraphData = {
  rows: GraphRow[];
  refs: Record<string, GraphRef[]>;
  lanes: number;
  page: number;
  hasMore: boolean;
  branch: string;
};
