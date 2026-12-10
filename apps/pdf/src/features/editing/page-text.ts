import type { Rect } from "~/features/editing/edit-plan";

// pdf.js text items, as `page.getTextContent()` returns them in the browser and on the server.
export type TextItem = {
  str: string;
  // The text matrix in PDF space: [a, b, c, d, x, y].
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
};

export function textItems(content: { items: unknown[] }): TextItem[] {
  return content.items.filter(
    (item): item is TextItem =>
      typeof item === "object" && item !== null && "str" in item,
  );
}

type Joined = { text: string; owners: { item: number; offset: number }[] };

// One string for the page. Each character remembers its item, so a match maps back to positions.
function join(items: TextItem[]): Joined {
  let text = "";
  const owners: Joined["owners"] = [];
  items.forEach((item, at) => {
    for (let offset = 0; offset < item.str.length; offset += 1) {
      text += item.str[offset];
      owners.push({ item: at, offset });
    }
    if (item.hasEOL) {
      text += "\n";
      owners.push({ item: -1, offset: 0 });
    }
  });
  return { text, owners };
}

export function pageText(items: TextItem[]) {
  return join(items)
    .text.replace(/[ \t]+\n/g, "\n")
    .trim();
}

const fold = (text: string) => text.toLowerCase().replace(/\s/g, " ");

/** The width of some text in any one font. Only the ratio between two widths counts. */
export type Measure = (text: string) => number;

const byLength: Measure = (text) => text.length;

function itemRect(
  item: TextItem,
  from: number,
  to: number,
  measure: Measure,
): Rect {
  const [a = 1, b = 0, , , x = 0, y = 0] = item.transform;
  const size = item.height || Math.hypot(a, b) || 10;
  const whole = measure(item.str) || 1;
  const start = (item.width * measure(item.str.slice(0, from))) / whole;
  const width = (item.width * measure(item.str.slice(from, to))) / whole;
  // Glyphs reach below the baseline, so the box starts a little lower than y.
  return [x + start, y - size * 0.22, width, size * 1.2];
}

/**
 * The boxes of each match of `query` on the page, ignoring case. A match across items gets one
 * box per item. `measure` places a match inside an item; by default every character is as wide.
 * Rotated text gets the boxes of its unrotated run, which is close enough to see.
 */
export function findText(
  items: TextItem[],
  query: string,
  measure: Measure = byLength,
): Rect[][] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const joined = join(items);
  const haystack = fold(joined.text);
  const matches: Rect[][] = [];
  let at = haystack.indexOf(needle);
  while (at !== -1) {
    const rects: Rect[] = [];
    let run: { item: number; from: number; to: number } | null = null;
    for (let index = at; index < at + needle.length; index += 1) {
      const owner = joined.owners[index]!;
      if (owner.item < 0) continue;
      if (run && run.item === owner.item) run.to = owner.offset + 1;
      else {
        if (run)
          rects.push(itemRect(items[run.item]!, run.from, run.to, measure));
        run = { item: owner.item, from: owner.offset, to: owner.offset + 1 };
      }
    }
    if (run) rects.push(itemRect(items[run.item]!, run.from, run.to, measure));
    if (rects.length) matches.push(rects);
    at = haystack.indexOf(needle, at + needle.length);
  }
  return matches;
}
