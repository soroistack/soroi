import type { Repo } from "~/features/repos/server/service";
import { rangeDiff } from "~/features/browse/server/diff";
import { rangeLog } from "~/features/browse/server/log";
import { branches, mergeBase } from "~/features/browse/server/refs";
import { openMrNumber } from "~/features/merge-requests/server/service";
import { defaultBranch } from "~/features/repos/server/service";
import { git } from "~/platform/git";

// A branch, tag or commit SHA, or "" when nothing matches.
async function resolveCommit(dir: string, ref: string) {
  if (!ref || ref.startsWith("-")) return "";
  const res = await git(dir, [
    "rev-parse",
    "--verify",
    "--quiet",
    "--end-of-options",
    `${ref}^{commit}`,
  ]);
  return res.ok ? res.stdout.toString("utf8").trim() : "";
}

// What head changes compared to base. "a...b" diffs from the merge base, like a merge request.
// "a..b" diffs the two commits directly. A spec without dots compares with the default branch.
export async function compare(repo: Repo, spec: string, canWrite: boolean) {
  const defaultRef = await defaultBranch(repo.dir);
  let mode: "..." | ".." = "...";
  let base = defaultRef;
  let head = spec;
  const three = spec.indexOf("...");
  const two = spec.indexOf("..");
  if (three >= 0) {
    base = spec.slice(0, three);
    head = spec.slice(three + 3);
  } else if (two >= 0) {
    base = spec.slice(0, two);
    head = spec.slice(two + 2);
    mode = "..";
  }
  if (!base) base = defaultRef;
  const out = {
    base,
    head,
    mode,
    error: "",
    commits: [] as Awaited<ReturnType<typeof rangeLog>>,
    diff: null as Awaited<ReturnType<typeof rangeDiff>> | null,
    headSha: "",
    canOpenMr: false,
    existingMr: null as number | null,
  };
  if (!head) return out;
  const [baseSha, headSha] = await Promise.all([
    resolveCommit(repo.dir, base),
    resolveCommit(repo.dir, head),
  ]);
  if (!baseSha)
    return { ...out, error: `No branch, tag or commit named ${base}` };
  if (!headSha)
    return { ...out, error: `No branch, tag or commit named ${head}` };
  const from =
    mode === "..." ? await mergeBase(repo.dir, baseSha, headSha) : baseSha;
  if (!from) return { ...out, error: "These two have no common history" };
  const [commits, diff, branchList] = await Promise.all([
    rangeLog(repo.dir, from, headSha, 250),
    rangeDiff(repo.dir, from, headSha),
    branches(repo.dir),
  ]);
  const names = new Set(branchList.map((b) => b.name));
  const canOpenMr =
    canWrite &&
    !repo.mirrorUrl &&
    names.has(base) &&
    names.has(head) &&
    base !== head &&
    commits.length > 0;
  return {
    ...out,
    commits,
    diff,
    headSha,
    canOpenMr,
    existingMr: canOpenMr ? await openMrNumber(repo.id, head, base) : null,
  };
}
