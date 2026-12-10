import type {
  EditPlan,
  Markup,
  PageKey,
  Rect,
} from "~/features/editing/edit-plan";
import type { PDFDocumentProxy } from "~/features/viewer/pdfjs";
import { createContext, useContext } from "react";

export type Tool =
  | "select"
  | "highlight"
  | "ink"
  | "text"
  | "note"
  | "signature";

/** A PDF whose pages are in the editor: the open one ("base") or one added to it. */
export type Source = {
  id: string;
  // Unique per opened document, for the page caches. The base PDF keeps the id "base".
  key: string;
  name: string;
  doc: PDFDocumentProxy;
  // The whole file, for saving. A PDF opened by URL fetches the bytes it does not have yet.
  load: () => Promise<ArrayBuffer>;
};

/** A drawn or typed signature, waiting to be placed. `ratio` is height / width. */
export type Signature = { png: string; ratio: number };

export type SearchHit = { page: PageKey; rects: Rect[]; position: number };

export type EditorValue = {
  sources: Record<string, Source>;
  plan: EditPlan;
  change: (next: (plan: EditPlan) => EditPlan) => void;
  tool: Tool;
  setTool: (tool: Tool) => void;
  highlightColor: string;
  inkColor: string;
  scale: number;
  selectedMarkup: string | null;
  setSelectedMarkup: (id: string | null) => void;
  editingMarkup: string | null;
  setEditingMarkup: (id: string | null) => void;
  signature: Signature | null;
  // After one note, text or signature, the editor goes back to the select tool.
  placed: () => void;
  searchHits: SearchHit[];
  activeHit: number | null;
};

export const EditorContext = createContext<EditorValue | null>(null);

export function useEditor() {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditor needs the editor page.");
  return value;
}

export function addMarkup(markup: Markup) {
  return (plan: EditPlan): EditPlan => ({
    ...plan,
    markups: [...plan.markups, markup],
  });
}

export function updateMarkup(
  id: string,
  update: (markup: Markup) => Markup | null,
) {
  return (plan: EditPlan): EditPlan => ({
    ...plan,
    markups: plan.markups.flatMap((markup) => {
      if (markup.id !== id) return [markup];
      const next = update(markup);
      return next ? [next] : [];
    }),
  });
}

/** Moves a markup by dx, dy in PDF space. */
export function moveMarkup(markup: Markup, dx: number, dy: number): Markup {
  switch (markup.kind) {
    case "highlight":
      return {
        ...markup,
        rects: markup.rects.map(([x, y, w, h]) => [x + dx, y + dy, w, h]),
      };
    case "ink":
      return {
        ...markup,
        points: markup.points.map(([x, y]) => [x + dx, y + dy]),
      };
    default:
      return { ...markup, x: markup.x + dx, y: markup.y + dy };
  }
}
