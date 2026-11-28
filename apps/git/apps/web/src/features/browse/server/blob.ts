import type { Blob } from "~/features/browse/browse";
import { highlightLines } from "~/features/browse/server/highlight";
import { isMarkdown, renderMarkdown } from "~/features/browse/server/markdown";
import { git } from "~/platform/git";

// Files above this size get a raw link instead of a preview.
export const maxPreviewBytes = 1024 * 1024;

const imageTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  ico: "image/x-icon",
  svg: "image/svg+xml",
};

function extension(path: string) {
  const dot = path.lastIndexOf(".");
  return dot < 0 ? "" : path.slice(dot + 1).toLowerCase();
}

export function isImage(path: string) {
  return extension(path) in imageTypes;
}

export function looksBinary(data: Buffer) {
  const head = data.subarray(0, 8000);
  if (head.includes(0)) return true;
  // The last bytes may cut a character in half.
  const text = head.subarray(0, Math.max(0, head.length - 4)).toString("utf8");
  return text.includes("�");
}

export async function blobSize(dir: string, commit: string, path: string) {
  const res = await git(dir, ["cat-file", "-s", `${commit}:${path}`]);
  return res.ok ? Number(res.stdout.toString("utf8").trim()) : null;
}

export async function rawBlob(dir: string, commit: string, path: string) {
  const res = await git(dir, ["cat-file", "blob", `${commit}:${path}`]);
  return res.ok ? res.stdout : null;
}

export async function readBlob(
  dir: string,
  commit: string,
  path: string,
): Promise<Blob | null> {
  const size = await blobSize(dir, commit, path);
  if (size === null) return null;
  if (isImage(path)) return { path, size, kind: "image" };
  if (size > maxPreviewBytes) return { path, size, kind: "large" };
  const data = await rawBlob(dir, commit, path);
  if (!data) return null;
  if (looksBinary(data)) return { path, size, kind: "binary" };
  const text = data.toString("utf8");
  const name = path.slice(path.lastIndexOf("/") + 1);
  return {
    path,
    size,
    kind: "text",
    lines: highlightLines(name, text),
    markdown: isMarkdown(path) ? renderMarkdown(text) : undefined,
  };
}

export function contentType(path: string, data: Buffer) {
  const image = imageTypes[extension(path)];
  if (image) return image;
  return looksBinary(data)
    ? "application/octet-stream"
    : "text/plain; charset=utf-8";
}
