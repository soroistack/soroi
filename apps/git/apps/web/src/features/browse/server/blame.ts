import type { BlameChunk } from "~/features/browse/browse";
import { blobSize, maxPreviewBytes } from "~/features/browse/server/blob";
import { highlightLines } from "~/features/browse/server/highlight";
import { git } from "~/platform/git";

type Result =
  | { ok: true; chunks: BlameChunk[] }
  | { ok: false; reason: "missing" | "large" };

export async function blame(
  dir: string,
  commit: string,
  path: string,
): Promise<Result> {
  const size = await blobSize(dir, commit, path);
  if (size === null) return { ok: false, reason: "missing" };
  if (size > maxPreviewBytes) return { ok: false, reason: "large" };
  const res = await git(dir, ["blame", "--porcelain", commit, "--", path]);
  if (!res.ok) return { ok: false, reason: "missing" };

  const meta = new Map<
    string,
    { author: string; date: number; subject: string }
  >();
  const shas: string[] = [];
  const raw: string[] = [];
  let current = "";
  for (const line of res.stdout.toString("utf8").split("\n")) {
    if (line.startsWith("\t")) {
      shas.push(current);
      raw.push(line.slice(1));
      continue;
    }
    const space = line.indexOf(" ");
    const key = space < 0 ? line : line.slice(0, space);
    const value = space < 0 ? "" : line.slice(space + 1);
    if (/^[0-9a-f]{40}$/.test(key)) {
      current = key;
      if (!meta.has(key)) meta.set(key, { author: "", date: 0, subject: "" });
      continue;
    }
    const m = meta.get(current);
    if (!m) continue;
    if (key === "author") m.author = value;
    else if (key === "author-time") m.date = Number(value);
    else if (key === "summary") m.subject = value;
  }

  const highlighted = highlightLines(
    path.slice(path.lastIndexOf("/") + 1),
    raw.join("\n"),
  );
  const chunks: BlameChunk[] = [];
  shas.forEach((sha, i) => {
    const text = highlighted[i] ?? "";
    const last = chunks.at(-1);
    if (last?.sha === sha) {
      last.lines.push(text);
      return;
    }
    const m = meta.get(sha) ?? { author: "", date: 0, subject: "" };
    chunks.push({
      sha,
      author: m.author,
      authorDate: m.date,
      subject: m.subject,
      startLine: i + 1,
      lines: [text],
    });
  });
  return { ok: true, chunks };
}
