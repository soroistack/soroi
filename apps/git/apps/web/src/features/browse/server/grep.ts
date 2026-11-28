import { git } from "~/platform/git";

export interface CodeMatch {
  path: string;
  line: number;
  text: string;
}

const maxMatches = 100;
const maxPerFile = 5;
const maxLine = 300;
// A few long lines (minified files) can fill this. The matches read so far still count.
const maxOutput = 1024 * 1024;

// Finds lines that contain the query at the commit. It ignores case and binary files.
export async function grep(dir: string, commit: string, query: string) {
  if (query.trim() === "") return [];
  // -z puts NUL after the path and the line number, so paths with colons parse safely.
  // -e keeps a query like "-v" from being read as an option.
  const res = await git(
    dir,
    [
      "grep",
      "-n",
      "-I",
      "-z",
      "--no-color",
      "--fixed-strings",
      "--ignore-case",
      `--max-count=${maxPerFile}`,
      "-e",
      query,
      "--end-of-options",
      commit,
      "--",
    ],
    { maxBytes: maxOutput },
  );
  // git grep exits with 1 when nothing matches.
  if (!res.ok && res.code === 1 && res.stdout.length === 0) return [];
  if (!res.ok && res.code !== null)
    throw new Error(`git grep failed: ${res.stderr}`);
  const prefix = `${commit}:`;
  const matches: CodeMatch[] = [];
  for (const record of res.stdout.toString("utf8").split("\n")) {
    if (matches.length >= maxMatches) break;
    const parts = record.split("\0");
    if (parts.length < 3) continue;
    const line = Number(parts[1]);
    if (!Number.isInteger(line)) continue;
    const path = parts[0] ?? "";
    matches.push({
      path: path.startsWith(prefix) ? path.slice(prefix.length) : path,
      line,
      text: [...parts.slice(2).join("\0").replace(/\r$/, "")]
        .slice(0, maxLine)
        .join(""),
    });
  }
  return matches;
}
