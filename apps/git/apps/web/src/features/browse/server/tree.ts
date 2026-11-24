import type { Readme, TreeEntry } from "~/features/browse/browse";
import {
  looksBinary,
  maxPreviewBytes,
  rawBlob,
} from "~/features/browse/server/blob";
import { isMarkdown, renderMarkdown } from "~/features/browse/server/markdown";
import { git } from "~/platform/git";

// Folders first, then files, by name. Null when the path is not a folder at the commit.
export async function tree(dir: string, commit: string, path: string) {
  const res = await git(dir, ["ls-tree", "-z", "-l", `${commit}:${path}`]);
  if (!res.ok) return null;
  const entries: TreeEntry[] = [];
  for (const record of res.stdout.toString("utf8").split("\0")) {
    const tab = record.indexOf("\t");
    if (tab < 0) continue;
    const [mode, type, , size] = record.slice(0, tab).split(/\s+/);
    const name = record.slice(tab + 1);
    const entry: TreeEntry = {
      name,
      path: path ? `${path}/${name}` : name,
      kind: "file",
      size: 0,
    };
    if (type === "tree") entry.kind = "dir";
    else if (type === "commit") entry.kind = "submodule";
    else if (mode === "120000") entry.kind = "symlink";
    else entry.size = Number(size) || 0;
    entries.push(entry);
  }
  return entries.sort((a, b) => {
    if ((a.kind === "dir") !== (b.kind === "dir"))
      return a.kind === "dir" ? -1 : 1;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
}

// "dir", "file" or null when the path does not exist at the commit.
export async function pathKind(dir: string, commit: string, path: string) {
  if (!path) return "dir";
  const res = await git(dir, ["cat-file", "-t", `${commit}:${path}`]);
  if (!res.ok) return null;
  const type = res.stdout.toString("utf8").trim();
  return type === "tree" ? "dir" : type === "blob" ? "file" : null;
}

// README.md first, then any README file in the folder.
export async function findReadme(
  dir: string,
  commit: string,
  entries: TreeEntry[],
): Promise<Readme | null> {
  const files = entries.filter(
    (e) => e.kind === "file" && e.size <= maxPreviewBytes,
  );
  const pick =
    files.find((e) => e.name.toLowerCase() === "readme.md") ??
    files.find((e) => e.name.toLowerCase().startsWith("readme"));
  if (!pick) return null;
  const data = await rawBlob(dir, commit, pick.path);
  if (!data || looksBinary(data)) return null;
  const text = data.toString("utf8");
  return isMarkdown(pick.path)
    ? { path: pick.path, html: renderMarkdown(text) }
    : { path: pick.path, text };
}

const maxFinderFiles = 20_000;

// Every file path at the commit, for the file finder.
export async function allFiles(dir: string, commit: string) {
  const res = await git(dir, ["ls-tree", "-r", "-z", "--name-only", commit]);
  if (!res.ok) return [];
  return res.stdout
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .slice(0, maxFinderFiles);
}
