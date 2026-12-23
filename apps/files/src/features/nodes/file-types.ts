// Shared by the server (types, safe serving) and the UI (icons, previews).

export type PreviewKind = "image" | "pdf" | "video" | "audio" | "text" | "none";

const BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  heic: "image/heic",
  pdf: "application/pdf",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  xml: "application/xml",
  yaml: "application/yaml",
  yml: "application/yaml",
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  ts: "text/plain",
  tsx: "text/plain",
  py: "text/x-python",
  sh: "application/x-sh",
  sql: "application/sql",
  log: "text/plain",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

/** The browser's type, or a guess from the name when the browser sent none or a generic one. */
export function mimeFor(name: string, declared: string) {
  const clean = declared.split(";")[0]!.trim().toLowerCase();
  if (clean && clean !== "application/octet-stream") return clean;
  return BY_EXTENSION[extensionOf(name)] ?? "application/octet-stream";
}

// SVG and HTML can carry scripts, so they never show inline.
const INLINE_IMAGES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
]);

const TEXT_TYPES = new Set([
  "application/json",
  "application/xml",
  "application/yaml",
  "application/x-sh",
  "application/sql",
  "application/javascript",
  "image/svg+xml",
]);

export function isTextLike(mime: string) {
  return mime.startsWith("text/") || TEXT_TYPES.has(mime);
}

export function previewKind(mime: string): PreviewKind {
  if (INLINE_IMAGES.has(mime)) return "image";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (isTextLike(mime)) return "text";
  return "none";
}

// The text preview reads at most this much, so a big log file does not freeze the page.
export const TEXT_PREVIEW_BYTES = 512 * 1024;

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}

/** A clean name, or an error text for people. */
export function checkName(raw: string): { name: string } | { error: string } {
  const name = raw.trim();
  if (!name) return { error: "Give it a name." };
  if (name.length > 255)
    return { error: "The name is longer than 255 characters." };
  if (name.includes("/") || name.includes("\\"))
    return { error: "A name cannot have a slash in it." };
  if (name === "." || name === "..") return { error: "Pick another name." };
  return { name };
}
