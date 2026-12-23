// The changes to a PDF before it is saved. The editor in the browser and the MCP tools both build
// a plan, and `applyEdits` writes it with pdf-lib. Shared by the UI and the server.

/** "base" is the PDF that is open. Other sources are PDFs merged into it. */
export type SourceId = string;

export const BASE: SourceId = "base";

/** One page of the result, in order. `rotate` is added to the page's own rotation. */
export type PageRef = { source: SourceId; index: number; rotate: number };

/** A page of a source, like "base:0". Markups point at the page they were drawn on. */
export type PageKey = string;

export const pageKey = (source: SourceId, index: number): PageKey =>
  `${source}:${index}`;

export type Point = [x: number, y: number];

/** x, y, width, height in the page's PDF space: points, y going up. */
export type Rect = [x: number, y: number, width: number, height: number];

// Coordinates are in the PDF space of the page, so a later rotation of the page keeps them in place.
// `rotate` (0, 90, 180, 270) keeps text and images upright on a page that was turned when they were added.
export type Markup =
  | {
      id: string;
      kind: "highlight";
      page: PageKey;
      rects: Rect[];
      color: string;
    }
  | {
      id: string;
      kind: "ink";
      page: PageKey;
      points: Point[];
      color: string;
      width: number;
    }
  | {
      id: string;
      kind: "text";
      page: PageKey;
      x: number;
      y: number;
      text: string;
      size: number;
      color: string;
      rotate: number;
    }
  | {
      id: string;
      kind: "note";
      page: PageKey;
      x: number;
      y: number;
      text: string;
    }
  | {
      id: string;
      kind: "image";
      page: PageKey;
      x: number;
      y: number;
      width: number;
      height: number;
      // A PNG data URL.
      png: string;
      rotate: number;
    };

export type MarkupKind = Markup["kind"];

export type FieldValue = string | boolean | string[];

export type EditPlan = {
  pages: PageRef[];
  markups: Markup[];
  fields: Record<string, FieldValue>;
};

export const HIGHLIGHT_COLORS = ["#ffd400", "#7ce38b", "#7cc7ff", "#ff8fb1"];
export const INK_COLORS = ["#d93025", "#1a73e8", "#188038", "#202124"];
export const NOTE_SIZE = 20;
export const TEXT_SIZE = 14;

/** The plan that keeps every page as it is. */
export function emptyPlan(pageCount: number): EditPlan {
  return {
    pages: Array.from({ length: pageCount }, (_, index) => ({
      source: BASE,
      index,
      rotate: 0,
    })),
    markups: [],
    fields: {},
  };
}

export function hasChanges(plan: EditPlan) {
  return (
    plan.markups.length > 0 ||
    Object.keys(plan.fields).length > 0 ||
    plan.pages.some(
      (page, at) =>
        page.source !== BASE || page.index !== at || page.rotate % 360 !== 0,
    )
  );
}

/** Moves the pages at `moved` (positions) to just before position `before`. */
export function movePages(
  plan: EditPlan,
  moved: number[],
  before: number,
): EditPlan {
  const set = new Set(moved);
  const kept = plan.pages.filter((_, at) => !set.has(at));
  const taken = plan.pages.filter((_, at) => set.has(at));
  const insertAt = plan.pages
    .slice(0, before)
    .filter((_, at) => !set.has(at)).length;
  return {
    ...plan,
    pages: [...kept.slice(0, insertAt), ...taken, ...kept.slice(insertAt)],
  };
}

export const normalAngle = (angle: number) => ((angle % 360) + 360) % 360;

/**
 * Page numbers like "1-3, 5" into 0-based indexes, in the order given. Refuses numbers past
 * `count`. Returns an error text for people when the input is wrong.
 */
export function parsePageList(input: string, count: number): number[] | string {
  const out: number[] = [];
  for (const part of input.split(",").map((value) => value.trim())) {
    if (!part) continue;
    const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(part);
    if (!match) return `"${part}" is not a page number or range.`;
    const from = Number(match[1]);
    const to = match[2] ? Number(match[2]) : from;
    if (from < 1 || to < 1 || from > count || to > count)
      return `The PDF has pages 1 to ${count}.`;
    const step = from <= to ? 1 : -1;
    for (let page = from; page !== to + step; page += step) out.push(page - 1);
  }
  if (out.length === 0) return "Name at least one page.";
  return out;
}
