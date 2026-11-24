import type { Diff, DiffLine, FileDiff, Hunk } from "~/features/browse/browse";
import { git } from "~/platform/git";

// Limits keep a huge commit from blowing the page budget. The page says when a diff is cut.
const maxDiffFiles = 300;
const maxDiffLines = 20_000;
const maxFileDiffLines = 3000;

const hunkHeader = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

// Reads "a/x b/x". A path with spaces is split in the middle, because both halves are equal unless renamed.
function splitGitHeader(raw: string): [string, string] {
  const s = raw.replaceAll('"', "");
  const at = s.indexOf(" b/");
  if (at >= 0 && s.split(" b/").length === 2)
    return [s.slice(0, at).replace(/^a\//, ""), s.slice(at + 3)];
  const half = Math.floor(s.length / 2);
  return [
    s.slice(0, half).replace(/^a\//, ""),
    s.slice(half + 1).replace(/^b\//, ""),
  ];
}

export function parseDiff(out: string): Diff {
  const diff: Diff = { files: [] };
  let file: FileDiff | null = null;
  let hunk: Hunk | null = null;
  let oldNo = 0;
  let newNo = 0;
  let total = 0;
  let fileLines = 0;

  const flush = () => {
    if (!file) return;
    if (hunk) file.hunks.push(hunk);
    hunk = null;
    diff.files.push(file);
    file = null;
  };

  for (const line of out.split("\n")) {
    if (line.startsWith("diff --git ")) {
      flush();
      if (diff.files.length >= maxDiffFiles) {
        diff.truncated = true;
        break;
      }
      const [oldPath, newPath] = splitGitHeader(
        line.slice("diff --git ".length),
      );
      file = {
        oldPath,
        newPath,
        status: "modified",
        additions: 0,
        deletions: 0,
        hunks: [],
      };
      fileLines = 0;
      continue;
    }
    const current: FileDiff | null = file;
    if (!current) continue;
    if (!hunk) {
      if (line.startsWith("new file mode")) current.status = "added";
      else if (line.startsWith("deleted file mode")) current.status = "deleted";
      else if (line.startsWith("rename from ")) {
        current.oldPath = line.slice("rename from ".length);
        current.status = "renamed";
      } else if (line.startsWith("rename to "))
        current.newPath = line.slice("rename to ".length);
      else if (line.startsWith("Binary files ")) current.binary = true;
    }
    const header = hunkHeader.exec(line);
    if (header) {
      if (hunk) current.hunks.push(hunk);
      oldNo = Number(header[1]);
      newNo = Number(header[2]);
      hunk = { header: line, lines: [] };
      continue;
    }
    const open: Hunk | null = hunk;
    if (!open || line.startsWith("\\")) continue;
    const kind = (line[0] ?? " ") as DiffLine["k"];
    if (kind === "+") current.additions++;
    if (kind === "-") current.deletions++;
    if (fileLines >= maxFileDiffLines || total >= maxDiffLines) {
      current.truncated = true;
      if (total >= maxDiffLines) diff.truncated = true;
      continue;
    }
    const entry: DiffLine = { k: kind, t: line.slice(1) };
    if (kind === "+") entry.n = newNo++;
    else if (kind === "-") entry.o = oldNo++;
    else {
      entry.o = oldNo++;
      entry.n = newNo++;
    }
    open.lines.push(entry);
    fileLines++;
    total++;
  }
  flush();
  return diff;
}

// A commit against its first parent. A root commit shows every file as added.
export async function commitDiff(dir: string, sha: string) {
  const res = await git(dir, [
    "diff-tree",
    "-p",
    "-M",
    "--root",
    "--diff-merges=first-parent",
    "--no-commit-id",
    "--no-color",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "--end-of-options",
    sha,
  ]);
  return res.ok ? parseDiff(res.stdout.toString("utf8")) : { files: [] };
}

// What head adds on top of base, like a merge request's changes.
export async function rangeDiff(dir: string, base: string, head: string) {
  const res = await git(dir, [
    "diff",
    "-M",
    "--no-color",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "--end-of-options",
    base,
    head,
  ]);
  return res.ok ? parseDiff(res.stdout.toString("utf8")) : { files: [] };
}
