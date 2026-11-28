import type { MarkedText } from "./page-scan";

// Tints only the words of a text, not its whole box, and never changes the page's DOM.
// Browsers without the CSS Custom Highlight API fall back to page CSS on the marked elements.
export const HIGHLIGHT_SUPPORT =
  typeof CSS !== "undefined" && "highlights" in CSS;

export type HighlightName = "copydeck-all" | "copydeck-hover" | "copydeck-open";

// The text without the spaces around it, so the tint does not run into the margins.
export function textRange(entry: MarkedText) {
  if (entry.target.kind !== "text") return null;
  const node = entry.target.node;
  const text = node.nodeValue ?? "";
  const start = text.length - text.trimStart().length;
  const end = text.trimEnd().length;
  if (end <= start) return null;
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  return range;
}

export function setHighlight(name: HighlightName, entries: MarkedText[]) {
  if (!HIGHLIGHT_SUPPORT) return;
  const ranges = entries
    .map(textRange)
    .filter((range): range is Range => range !== null);
  if (ranges.length === 0) CSS.highlights.delete(name);
  else CSS.highlights.set(name, new Highlight(...ranges));
}

export function clearHighlights() {
  if (!HIGHLIGHT_SUPPORT) return;
  for (const name of ["copydeck-all", "copydeck-hover", "copydeck-open"])
    CSS.highlights.delete(name);
}
