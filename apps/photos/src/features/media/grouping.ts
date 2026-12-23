import type { MediaItem } from "~/features/media/media-item";
import { dayKeyOf, monthKeyOf } from "~/features/media/dates";

export type DayGroup = {
  day: string;
  place: string | null;
  items: MediaItem[];
};
export type MonthGroup = { month: string; days: DayGroup[] };

// The place most photos of the day share, for the day heading.
function commonPlace(items: MediaItem[]) {
  const counts = new Map<string, number>();
  for (const item of items)
    if (item.place) counts.set(item.place, (counts.get(item.place) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Items come sorted by time, newest first. Days keep that order; photos inside a day run forward.
export function groupByMonth(items: MediaItem[]): MonthGroup[] {
  const months: MonthGroup[] = [];
  for (const item of items) {
    const month = monthKeyOf(item.takenAt);
    const day = dayKeyOf(item.takenAt);
    let monthGroup = months.at(-1);
    if (monthGroup?.month !== month) {
      monthGroup = { month, days: [] };
      months.push(monthGroup);
    }
    let dayGroup = monthGroup.days.at(-1);
    if (dayGroup?.day !== day) {
      dayGroup = { day, place: null, items: [] };
      monthGroup.days.push(dayGroup);
    }
    dayGroup.items.push(item);
  }
  for (const month of months)
    for (const day of month.days) {
      day.items.reverse();
      day.place = commonPlace(day.items);
    }
  return months;
}

// The order the grid shows, for shift-click ranges and for the viewer's arrows.
export function gridOrder(months: MonthGroup[]) {
  return months.flatMap((month) => month.days.flatMap((day) => day.items));
}

export function monthAnchor(month: string) {
  return `month-${month}`;
}
