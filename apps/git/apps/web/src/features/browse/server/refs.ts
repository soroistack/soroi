import type { Ref } from "~/features/browse/browse";
import { defaultBranch } from "~/features/repos/server/service";
import { git, gitText } from "~/platform/git";

async function forEachRef(dir: string, prefix: string, format: string) {
  const out = await gitText(dir, [
    "for-each-ref",
    "--sort=-creatordate",
    "--count=500",
    `--format=${format}`,
    prefix,
  ]);
  const refs: Ref[] = [];
  for (const line of out.trim().split("\n")) {
    const [name, sha, date, ...subject] = line.split("\0");
    if (!name || !sha || date === undefined) continue;
    refs.push({ name, sha, date: Number(date), subject: subject.join("\0") });
  }
  return refs;
}

// Branches, newest commit first.
export async function branches(dir: string) {
  const [refs, head] = await Promise.all([
    forEachRef(
      dir,
      "refs/heads/",
      "%(refname:lstrip=2)%00%(objectname)%00%(committerdate:unix)%00%(subject)",
    ),
    defaultBranch(dir),
  ]);
  return refs.map((ref) => ({ ...ref, isDefault: ref.name === head }));
}

// Tags use the date of the tag, or of the commit for a light tag.
export async function tags(dir: string) {
  const refs = await forEachRef(
    dir,
    "refs/tags/",
    "%(refname:lstrip=2)%00%(if)%(*objectname)%(then)%(*objectname)%(else)%(objectname)%(end)%00%(creatordate:unix)%00%(subject)",
  );
  return refs.map((ref) => ({ ...ref, isDefault: false }));
}

const shaPattern = /^[0-9a-f]{7,40}$/;

export interface Resolved {
  ref: string;
  path: string;
  commit: string;
}

// Splits URL segments into a ref and a path. Branch names can contain slashes, so it tries the longest
// prefix that names a branch or tag. A commit SHA also works as the ref.
export async function resolveRefPath(
  dir: string,
  segments: string[],
): Promise<Resolved | null> {
  if (segments.length === 0) return null;
  const listed = await git(dir, [
    "for-each-ref",
    "--format=%(refname:lstrip=2)",
    "refs/heads/",
    "refs/tags/",
  ]);
  if (!listed.ok) return null;
  const names = new Set(
    listed.stdout.toString("utf8").split("\n").filter(Boolean),
  );
  let ref = "";
  let rest: string[] = [];
  for (let i = segments.length; i >= 1; i--) {
    const candidate = segments.slice(0, i).join("/");
    if (names.has(candidate)) {
      ref = candidate;
      rest = segments.slice(i);
      break;
    }
  }
  const first = segments[0] ?? "";
  if (!ref && shaPattern.test(first)) {
    ref = first;
    rest = segments.slice(1);
  }
  if (!ref) return null;
  const commit = await git(dir, [
    "rev-parse",
    "--verify",
    "--quiet",
    "--end-of-options",
    `${ref}^{commit}`,
  ]);
  if (!commit.ok) return null;
  return {
    ref,
    path: rest.filter(Boolean).join("/"),
    commit: commit.stdout.toString("utf8").trim(),
  };
}

export function isSha(value: string) {
  return shaPattern.test(value);
}

// The commit a branch points at, or "" when the branch does not exist.
export async function branchSha(dir: string, branch: string) {
  const res = await git(dir, [
    "rev-parse",
    "--verify",
    "--quiet",
    "--end-of-options",
    `refs/heads/${branch}^{commit}`,
  ]);
  return res.ok ? res.stdout.toString("utf8").trim() : "";
}

export async function mergeBase(dir: string, a: string, b: string) {
  const res = await git(dir, ["merge-base", "--end-of-options", a, b]);
  return res.ok ? res.stdout.toString("utf8").trim() : "";
}
