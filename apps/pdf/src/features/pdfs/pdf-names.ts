// Shared by the UI and the server.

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

/** A file name that ends in ".pdf", without path parts or control characters. */
export function pdfName(raw: string) {
  const base = [...raw]
    .map((char) =>
      char.charCodeAt(0) < 32 ||
      char === "\u007f" ||
      char === "/" ||
      char === "\\"
        ? " "
        : char,
    )
    .join("")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.pdf$/i, "")
    .slice(0, 200)
    .trim();
  return `${base || "Untitled"}.pdf`;
}

/** The name without ".pdf", for titles. */
export const pdfTitle = (name: string) => name.replace(/\.pdf$/i, "");

/** "Contract (pages 2-3).pdf" for pages split out of "Contract.pdf". `pages` are 0-based. */
export function splitName(name: string, pages: number[]) {
  const sorted = [...pages].sort((a, b) => a - b);
  const contiguous = sorted.every(
    (page, at) => at === 0 || page === sorted[at - 1]! + 1,
  );
  const label =
    sorted.length === 1
      ? `page ${sorted[0]! + 1}`
      : contiguous
        ? `pages ${sorted[0]! + 1}-${sorted.at(-1)! + 1}`
        : `${sorted.length} pages`;
  return pdfName(`${pdfTitle(name)} (${label})`);
}
