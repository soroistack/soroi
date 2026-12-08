import { addDays, monthStart } from "~/features/clock/days";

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
