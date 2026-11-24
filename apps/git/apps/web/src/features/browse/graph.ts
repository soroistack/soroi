import type { Commit } from "~/features/browse/browse";

// One stroke inside a row. Y is in half rows: 0 is the top edge, 1 the dot, 2 the bottom edge.
export interface GraphLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: number;
}

export type GraphRow = Commit & {
  col: number;
  color: number;
  lines: GraphLine[];
};

export interface GraphRef {
  name: string;
  kind: "branch" | "tag";
  isDefault?: boolean;
}

export function graphUrl(
  repo: { namespace: string; name: string },
  branch = "",
  page = 1,
) {
  const q = new URLSearchParams();
  if (branch) q.set("branch", branch);
  if (page > 1) q.set("page", String(page));
  const qs = q.toString();
  return `/${repo.namespace}/${repo.name}/graph${qs ? `?${qs}` : ""}`;
}
