import { isDate } from "~/features/clock/zone";

export type WeekSearch = { week?: string };

// "?week=2026-11-30" picks a week. Anything else shows the current one.
export function validateWeekSearch(
  search: Record<string, unknown>,
): WeekSearch {
  return typeof search.week === "string" && isDate(search.week)
    ? { week: search.week }
    : {};
}
