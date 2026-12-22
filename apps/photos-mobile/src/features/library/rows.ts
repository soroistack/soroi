import type { MediaItem } from "~/features/api/types";
import { dayLabel } from "~/features/library/dates";

// The grid is one list of rows, so a long library scrolls with one virtualised list:
// a heading per day, then rows of `columns` tiles. Photos inside a day run forward, as on the web.

export type GridRow =
  | { type: "day"; key: string; label: string; place: string | null }
  | { type: "tiles"; key: string; items: MediaItem[] };

// The place most photos of the day share.
function commonPlace(items: MediaItem[]) {
  const counts = new Map<string, number>();
  for (const item of items)
    if (item.place) counts.set(item.place, (counts.get(item.place) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function tileRows(items: MediaItem[], columns: number, prefix: string) {
  const rows: GridRow[] = [];
  for (let i = 0; i < items.length; i += columns)
    rows.push({
      type: "tiles",
      key: `${prefix}-${i}`,
      items: items.slice(i, i + columns),
    });
  return rows;
}

/** Items come newest first. With `byDay` off, the grid keeps their order without headings. */
export function gridRows(
  items: MediaItem[],
  columns: number,
  today: string,
  byDay = true,
): GridRow[] {
  if (!byDay) return tileRows(items, columns, "all");
  const days: { day: string; items: MediaItem[] }[] = [];
  for (const item of items) {
    const day = item.takenAt.slice(0, 10);
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days.flatMap(({ day, items: dayItems }) => {
    const forward = [...dayItems].reverse();
    return [
      {
        type: "day" as const,
        key: `day-${day}`,
        label: dayLabel(day, today),
        place: commonPlace(forward),
      },
      ...tileRows(forward, columns, day),
    ];
  });
}

/** The order the grid shows, for swiping in the viewer. */
export function gridOrder(rows: GridRow[]) {
  return rows.flatMap((row) => (row.type === "tiles" ? row.items : []));
}
