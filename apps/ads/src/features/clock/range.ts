import {
  addDays,
  dayOfMonth,
  monthEnd,
  monthStart,
} from "~/features/clock/days";

export const RANGES = ["today", "7d", "30d", "month"] as const;
export type Range = (typeof RANGES)[number];

export const rangeLabel: Record<Range, string> = {
  today: "Today",
  "7d": "7 days",
  "30d": "30 days",
  month: "This month",
};

// "7 days" and "30 days" end today, like the platforms' own pickers.
export function rangeDays(range: Range, today: string) {
  const from =
    range === "today"
      ? today
      : range === "7d"
        ? addDays(today, -6)
        : range === "30d"
          ? addDays(today, -29)
          : monthStart(today);
  return { from, to: today };
}

// The range of one ad account, whose today can be the day before or after the workspace's. The month
// is the workspace's month for every account, so no account adds a month that is over.
export function accountRange(
  range: Range,
  today: string,
  workspaceToday: string,
) {
  if (range !== "month") return rangeDays(range, today);
  const end = monthEnd(workspaceToday);
  return { from: monthStart(workspaceToday), to: today < end ? today : end };
}

// The period the range is compared with: the days just before it, or last month up to the same
// day. Today has no fair comparison, because yesterday is a full day.
export function previousDays(range: Range, today: string) {
  if (range === "today") return null;
  const { from } = rangeDays(range, today);
  const before = addDays(from, -1);
  if (range === "month") {
    const start = monthStart(before);
    const sameDay = addDays(start, dayOfMonth(today) - 1);
    return { from: start, to: sameDay < before ? sameDay : before };
  }
  const length = range === "7d" ? 7 : 30;
  return { from: addDays(from, -length), to: before };
}
