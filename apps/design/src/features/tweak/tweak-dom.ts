// DOM helpers for the tweak mode. They read and change the document inside the option's iframe.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Sides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const SIDES = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof SIDES)[number];

export interface BoxInfo {
  rect: Rect;
  padding: Sides;
  margin: Sides;
  display: string;
  // Main axis of a flex container, or of a block parent ("column").
  direction: "row" | "column";
  isFlex: boolean;
  isGrid: boolean;
  rowGap: number;
  columnGap: number;
  positioned: boolean;
}

export interface GapRegion {
  rect: Rect;
  // "column" = the space between items side by side, changed by column-gap.
  axis: "row" | "column";
}

const SKIP = new Set([
  "HTML",
  "HEAD",
  "SCRIPT",
  "STYLE",
  "META",
  "LINK",
  "TITLE",
  "NOSCRIPT",
  "TEMPLATE",
  "BR",
]);

// Attributes the editor adds while it works. They never reach the saved HTML.
const WORK_ATTRIBUTES = ["contenteditable", "spellcheck", "data-soroi-drag"];

export function isSelectable(node: EventTarget | null): node is HTMLElement {
  if (!node || !(node as Node).nodeType) return false;
  const element = node as Element;
  return (
    element.nodeType === 1 &&
    !SKIP.has(element.tagName.toUpperCase()) &&
    // SVG parts are too small to tweak; the whole <svg> is the target.
    !(element.namespaceURI?.includes("svg") && element.tagName !== "svg")
  );
}

// The element to select for a pointer target: SVG parts select their <svg>.
export function selectableFrom(node: EventTarget | null): HTMLElement | null {
  let current = node as Element | null;
  while (current && !isSelectable(current)) current = current.parentElement;
  return (current as HTMLElement | null) ?? null;
}

function px(value: string) {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : 0;
}

function toRect(rect: DOMRect): Rect {
  return { x: rect.left, y: rect.top, w: rect.width, h: rect.height };
}

function styleOf(element: Element) {
  return element.ownerDocument.defaultView!.getComputedStyle(element);
}

export function boxOf(element: Element): BoxInfo {
  const style = styleOf(element);
  const display = style.display;
  const isFlex = display.includes("flex");
  const isGrid = display.includes("grid");
  return {
    rect: toRect(element.getBoundingClientRect()),
    padding: {
      top: px(style.paddingTop),
      right: px(style.paddingRight),
      bottom: px(style.paddingBottom),
      left: px(style.paddingLeft),
    },
    margin: {
      top: px(style.marginTop),
      right: px(style.marginRight),
      bottom: px(style.marginBottom),
      left: px(style.marginLeft),
    },
    display,
    direction:
      isFlex && style.flexDirection.startsWith("row") ? "row" : "column",
    isFlex,
    isGrid,
    rowGap: px(style.rowGap),
    columnGap: px(style.columnGap),
    positioned: style.position === "absolute" || style.position === "fixed",
  };
}

// Children that take part in the layout: shown and not taken out of the flow.
export function flowChildren(element: Element) {
  return [...element.children].filter((child) => {
    if (!isSelectable(child)) return false;
    const style = styleOf(child);
    if (style.display === "none" || style.display === "contents") return false;
    if (style.position === "absolute" || style.position === "fixed")
      return false;
    const rect = child.getBoundingClientRect();
    return rect.width > 0 || rect.height > 0;
  }) as HTMLElement[];
}

// The gaps between neighbouring items of a flex or grid container, where a drag changes the gap.
export function gapRegions(element: Element, box = boxOf(element)) {
  if (!box.isFlex && !box.isGrid) return [];
  const items = flowChildren(element).map((child) =>
    child.getBoundingClientRect(),
  );
  const regions: GapRegion[] = [];
  for (let index = 1; index < items.length; index += 1) {
    const a = items[index - 1]!;
    const b = items[index]!;
    const sideBySide =
      b.left >= a.right - 1 && b.top < a.bottom && b.bottom > a.top;
    const stacked = b.top >= a.bottom - 1;
    if (sideBySide) {
      const top = Math.min(a.top, b.top);
      regions.push({
        axis: "column",
        rect: {
          x: a.right,
          y: top,
          w: Math.max(0, b.left - a.right),
          h: Math.max(a.bottom, b.bottom) - top,
        },
      });
    } else if (stacked) {
      const left = Math.min(a.left, b.left);
      regions.push({
        axis: "row",
        rect: {
          x: left,
          y: a.bottom,
          w: Math.max(a.right, b.right) - left,
          h: Math.max(0, b.top - a.bottom),
        },
      });
    }
  }
  return regions;
}

// A short name for an element, like `h1 "Bread before eight"` or `div.hero-copy`.
export function describe(element: Element) {
  const tag = element.tagName.toLowerCase();
  const className =
    typeof element.className === "string"
      ? element.className.trim().split(/\s+/).filter(Boolean)[0]
      : undefined;
  const base = className ? `${tag}.${className}` : tag;
  const text = (element.textContent ?? "").replace(/\s+/g, " ").trim();
  if (!text || element.children.length > 3) return base;
  const short = text.length > 40 ? `${text.slice(0, 40)}...` : text;
  return `${base} "${short}"`;
}

export function ancestorsOf(element: Element) {
  const chain: HTMLElement[] = [];
  let current: Element | null = element;
  while (current && isSelectable(current)) {
    chain.unshift(current as HTMLElement);
    current = current.parentElement;
  }
  return chain;
}

const INLINE_TAGS = new Set([
  "A",
  "B",
  "BR",
  "CODE",
  "EM",
  "I",
  "MARK",
  "SMALL",
  "SPAN",
  "STRONG",
  "SUB",
  "SUP",
  "U",
  "S",
]);

// Text can be edited in place when the element holds text and only inline markup.
export function hasEditableText(element: Element) {
  if (!(element.textContent ?? "").trim()) return false;
  return [...element.querySelectorAll("*")].every((child) =>
    INLINE_TAGS.has(child.tagName.toUpperCase()),
  );
}

export function serializeDocument(doc: Document) {
  const root = doc.documentElement.cloneNode(true) as HTMLElement;
  for (const name of WORK_ATTRIBUTES) {
    for (const element of root.querySelectorAll(`[${name}]`))
      element.removeAttribute(name);
  }
  for (const element of root.querySelectorAll('[style=""]'))
    element.removeAttribute("style");
  const doctype = doc.doctype ? `<!doctype ${doc.doctype.name}>\n` : "";
  return `${doctype}${root.outerHTML}\n`;
}

// A drop target for an element dragged among its siblings. Same parent only, so a drag never
// breaks the structure the agent wrote.
export function dropTarget(
  dragged: HTMLElement,
  point: { x: number; y: number },
): { before: Element | null; line: Rect } | null {
  const parent = dragged.parentElement;
  if (!parent) return null;
  const siblings = flowChildren(parent).filter((child) => child !== dragged);
  if (siblings.length === 0) return null;
  const direction = boxOf(parent).direction;
  const along = (rect: DOMRect) =>
    direction === "row"
      ? { start: rect.left, end: rect.right }
      : { start: rect.top, end: rect.bottom };
  const value = direction === "row" ? point.x : point.y;
  let before: HTMLElement | null = null;
  for (const sibling of siblings) {
    const span = along(sibling.getBoundingClientRect());
    if (value < (span.start + span.end) / 2) {
      before = sibling;
      break;
    }
  }
  const anchor = before ?? siblings[siblings.length - 1]!;
  const rect = anchor.getBoundingClientRect();
  const edge = before
    ? direction === "row"
      ? rect.left
      : rect.top
    : direction === "row"
      ? rect.right
      : rect.bottom;
  const line: Rect =
    direction === "row"
      ? { x: edge - 1, y: rect.top, w: 2, h: rect.height }
      : { x: rect.left, y: edge - 1, w: rect.width, h: 2 };
  return { before, line };
}

export function snap(value: number, free: boolean) {
  const rounded = free ? Math.round(value) : Math.round(value / 4) * 4;
  return Math.max(0, rounded);
}
