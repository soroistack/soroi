import type { DayKey } from "~/features/views/days";
import type { DayItem } from "~/features/views/items";
import { addDays, dayStart, keyIn } from "~/features/views/days";
import { dayLabel } from "~/features/views/format";
import { itemColors } from "~/features/views/item-colors";
import { titleOf } from "~/features/views/items";

// What the home screen widget shows. Widgets cannot fetch, so the app builds these props
// and hands them over. Only strings and plain values: props cross a JSON bridge.

export type WidgetRow = {
  // "Today", "Tomorrow" or "Tue 8 Dec". The widget starts a new group when it changes.
  day: string;
  title: string;
  time: string;
  // The calendar colour for a light and a dark home screen.
  light: string;
  dark: string;
};

export type AgendaWidgetProps = {
  signedIn: boolean;
  weekday: string;
  date: string;
  month: string;
  rows: WidgetRow[];
  // Shown when there are no rows.
  note: string;
};

// The large widget fits about eight rows. Smaller ones show the first few.
const MAX_ROWS = 8;

// Timed items that are over drop out. Done tasks too: the widget shows what is still ahead.
function ahead(item: DayItem, at: Date) {
  if (item.type === "event")
    return item.occurrence.allDay || item.occurrence.end > at;
  if (item.type === "task") return item.task.done !== true;
  return true;
}

function rowDay(day: DayKey, today: DayKey) {
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  return dayLabel(day, "EEE d MMM");
}

function rowTime(item: DayItem) {
  if (item.type === "holiday") return "Holiday";
  return item.time ?? "Any time";
}

/** The widget at the instant `at`: the date and the next items from that day on. */
export function widgetProps(
  days: Map<DayKey, DayItem[]>,
  at: Date,
  timeZone: string,
): AgendaWidgetProps {
  const today = keyIn(at, timeZone);
  const rows: WidgetRow[] = [];
  for (const day of [...days.keys()].sort()) {
    if (day < today) continue;
    for (const item of days.get(day) ?? []) {
      if (rows.length === MAX_ROWS) break;
      if (!ahead(item, at)) continue;
      rows.push({
        day: rowDay(day, today),
        title: titleOf(item),
        time: rowTime(item),
        light: itemColors(item, false).dot,
        dark: itemColors(item, true).dot,
      });
    }
  }
  return {
    signedIn: true,
    weekday: dayLabel(today, "EEEE"),
    date: String(Number(today.slice(8))),
    month: dayLabel(today, "MMMM"),
    rows,
    note: "Nothing planned this week.",
  };
}

// Entries for at most this many instants. WidgetKit keeps a short timeline anyway.
const MAX_ENTRIES = 40;

/**
 * iOS widget timeline: new props now, whenever a timed event ends and at each midnight,
 * so the widget moves on without the app. Android has no timelines and shows the first entry.
 */
export function widgetTimeline(
  days: Map<DayKey, DayItem[]>,
  now: Date,
  timeZone: string,
) {
  const today = keyIn(now, timeZone);
  const times = new Set<number>([now.getTime()]);
  for (let i = 1; i <= 7; i++)
    times.add(dayStart(addDays(today, i), timeZone).getTime());
  for (const items of days.values()) {
    for (const item of items) {
      if (item.type !== "event" || item.occurrence.allDay) continue;
      const end = item.occurrence.end.getTime();
      if (end > now.getTime()) times.add(end);
    }
  }
  return [...times]
    .sort((a, b) => a - b)
    .slice(0, MAX_ENTRIES)
    .map((time) => {
      const date = new Date(time);
      return { date, props: widgetProps(days, date, timeZone) };
    });
}

export const SIGNED_OUT: AgendaWidgetProps = {
  signedIn: false,
  weekday: "",
  date: "",
  month: "",
  rows: [],
  note: "Open Calendar and sign in.",
};
