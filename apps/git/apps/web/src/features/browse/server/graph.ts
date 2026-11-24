import type { GraphRef } from "~/features/browse/graph";
import { layout } from "~/features/browse/server/graph-layout";
import { parseCommits } from "~/features/browse/server/log";
import { git, gitText } from "~/platform/git";

// The empty body field keeps the record shape that parseCommits expects.
const graphFormat = "--format=%H%x00%P%x00%an%x00%ae%x00%at%x00%s%x00%x1e";

const refRank = (r: GraphRef) =>
  r.isDefault ? 0 : r.kind === "branch" ? 1 : 2;

// Maps commit shas to the branches and tags that point at them. Annotated tags use the tagged commit.
// The default branch comes first, then other branches, then tags.
async function graphRefs(dir: string, defaultBranch: string) {
  const out = await gitText(dir, [
    "for-each-ref",
    "--format=%(refname)%00%(objectname)%00%(*objectname)",
    "refs/heads/",
    "refs/tags/",
  ]);
  const refs = new Map<string, GraphRef[]>();
  for (const line of out.trim().split("\n")) {
    const [name = "", object = "", peeled = ""] = line.split("\0");
    if (!object) continue;
    const sha = peeled || object;
    const ref: GraphRef = name.startsWith("refs/heads/")
      ? {
          name: name.slice("refs/heads/".length),
          kind: "branch",
          isDefault: name === `refs/heads/${defaultBranch}`,
        }
      : { name: name.slice("refs/tags/".length), kind: "tag" };
    refs.set(sha, [...(refs.get(sha) ?? []), ref]);
  }
  for (const list of refs.values())
    list.sort((a, b) => refRank(a) - refRank(b));
  return refs;
}

// Lays out one page of history with lanes. An empty branch means all branches and tags.
// The layout always starts at the newest commit, so lanes and colors stay the same on every page.
export async function commitGraph(
  dir: string,
  branch: string,
  defaultBranch: string,
  skip: number,
  limit: number,
) {
  const args = [
    "log",
    graphFormat,
    "--date-order",
    "-n",
    String(skip + limit + 1),
  ];
  if (branch) args.push("--end-of-options", `refs/heads/${branch}`);
  else args.push("--branches", "--tags");
  const [out, tip, refs] = await Promise.all([
    gitText(dir, args),
    git(dir, [
      "rev-parse",
      "--verify",
      "--quiet",
      "--end-of-options",
      `refs/heads/${defaultBranch}^{commit}`,
    ]),
    graphRefs(dir, defaultBranch),
  ]);
  const reserve =
    tip.ok && (!branch || branch === defaultBranch)
      ? tip.stdout.toString("utf8").trim()
      : "";
  const all = layout(
    parseCommits(out).map((c) => ({ ...c, body: undefined })),
    reserve,
  ).slice(skip);
  const rows = all.slice(0, limit);
  let lanes = 0;
  for (const r of rows) {
    lanes = Math.max(lanes, r.col + 1);
    for (const l of r.lines) lanes = Math.max(lanes, l.x1 + 1, l.x2 + 1);
  }
  const shown: Record<string, GraphRef[]> = {};
  for (const r of rows) {
    const list = refs.get(r.sha);
    if (list) shown[r.sha] = list;
  }
  return { rows, refs: shown, lanes, hasMore: all.length > limit };
}
