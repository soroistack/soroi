import type { MonthGroup } from "~/features/media/grouping";
import { monthAnchor } from "~/features/media/grouping";

export type ScrubMonth = { month: string; start: number; size: number };

export const SCROLLER_ID = "scroller";

// Rail space per month follows its photo count. The extra 3 keeps short months reachable.
export function scrubberLayout(months: MonthGroup[]): ScrubMonth[] {
  const weights = months.map(
    (month) => 3 + month.days.reduce((sum, day) => sum + day.items.length, 0),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  let start = 0;
  return months.map((month, index) => {
    const size = weights[index]! / total;
    const entry = { month: month.month, start, size };
    start += size;
    return entry;
  });
}

export function monthAt(layout: ScrubMonth[], fraction: number) {
  let found = layout[0];
  for (const entry of layout) {
    if (entry.start > fraction) break;
    found = entry;
  }
  return found;
}

// The newest month of each year carries the year's label. Labels closer than 4% of the rail are left out.
export function yearLabels(layout: ScrubMonth[]) {
  const labels: { year: string; start: number }[] = [];
  for (const entry of layout) {
    const year = entry.month.slice(0, 4);
    const last = labels.at(-1);
    if (last?.year === year) continue;
    if (last && entry.start - last.start < 0.04) continue;
    if (labels.some((label) => label.year === year)) continue;
    labels.push({ year, start: entry.start });
  }
  return labels;
}

function sectionBox(scroller: HTMLElement, month: string) {
  const element = document.getElementById(monthAnchor(month));
  if (!element) return null;
  const top =
    element.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop;
  return { top, height: Math.max(1, element.offsetHeight) };
}

// Rail position to scroll position. Inside a month it moves in step with the month's real height.
export function scrollTopFor(
  scroller: HTMLElement,
  layout: ScrubMonth[],
  fraction: number,
) {
  const max = scroller.scrollHeight - scroller.clientHeight;
  if (fraction <= 0) return 0;
  if (fraction >= 1) return max;
  const entry = monthAt(layout, fraction);
  const box = entry ? sectionBox(scroller, entry.month) : null;
  if (!entry || !box) return 0;
  return Math.min(
    max,
    box.top + ((fraction - entry.start) / entry.size) * box.height,
  );
}

// Scroll position to rail position, the reverse of scrollTopFor.
export function fractionFor(scroller: HTMLElement, layout: ScrubMonth[]) {
  const max = scroller.scrollHeight - scroller.clientHeight;
  if (max <= 0) return 0;
  const top = scroller.scrollTop;
  if (top >= max - 1) return 1;
  let fraction = 0;
  for (const entry of layout) {
    const box = sectionBox(scroller, entry.month);
    if (!box) continue;
    if (box.top > top) break;
    fraction =
      entry.start + Math.min(1, (top - box.top) / box.height) * entry.size;
  }
  return fraction;
}
