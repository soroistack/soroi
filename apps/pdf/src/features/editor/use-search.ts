import type { PageRef } from "~/features/editing/edit-plan";
import type { TextItem } from "~/features/editing/page-text";
import type { SearchHit, Source } from "~/features/editor/editor-context";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { pageKey } from "~/features/editing/edit-plan";
import { findText, pageText, textItems } from "~/features/editing/page-text";

export type SearchResult = SearchHit & { pageNumber: number; excerpt: string };

const texts = new WeakMap<object, Map<number, Promise<TextItem[]>>>();

// pdf.js reads each page's text once per document.
function itemsOf(source: Source, index: number) {
  let pages = texts.get(source.doc);
  if (!pages) {
    pages = new Map();
    texts.set(source.doc, pages);
  }
  let found = pages.get(index);
  if (!found) {
    found = source.doc
      .getPage(index + 1)
      .then((page) => page.getTextContent())
      .then(textItems);
    pages.set(index, found);
  }
  return found;
}

let context: CanvasRenderingContext2D | null = null;

// A sans-serif font in the browser is close to most PDF text, so matches line up with the words.
function measure(text: string) {
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return text.length;
  context.font = "100px Helvetica, Arial, sans-serif";
  return context.measureText(text).width;
}

function excerpts(text: string, needle: string) {
  const lower = text.toLowerCase().replace(/\s/g, " ");
  const out: string[] = [];
  let at = lower.indexOf(needle);
  while (at !== -1) {
    const start = Math.max(0, at - 40);
    out.push(
      `${start > 0 ? "…" : ""}${text.slice(start, at + needle.length + 40).replace(/\s+/g, " ")}`,
    );
    at = lower.indexOf(needle, at + needle.length);
  }
  return out;
}

/** Every match of `query` in the pages, in page order. */
export function useSearch(
  sources: Record<string, Source>,
  pages: PageRef[],
  query: string,
) {
  const needle = query.trim().toLowerCase();
  return useQuery({
    queryKey: [
      "pdf-search",
      needle,
      pages.map((ref) => pageKey(ref.source, ref.index)).join(","),
      Object.values(sources).map((source) => source.key),
    ],
    enabled: needle.length > 0,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    queryFn: async () => {
      const results: SearchResult[] = [];
      for (const [at, ref] of pages.entries()) {
        const items = await itemsOf(sources[ref.source]!, ref.index);
        const found = findText(items, needle, measure);
        if (found.length === 0) continue;
        const lines = excerpts(pageText(items), needle);
        found.forEach((rects, index) =>
          results.push({
            page: pageKey(ref.source, ref.index),
            rects,
            position: results.length,
            pageNumber: at + 1,
            excerpt: lines[index] ?? lines[0] ?? "",
          }),
        );
      }
      return results;
    },
  });
}
