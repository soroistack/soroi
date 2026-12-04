import {
  addDays,
  firstOfMonth,
  isDate,
  lastOfMonth,
} from "~/features/clock/zone";

export type PeriodSearch = { from?: string; to?: string };
export type ReportSearch = PeriodSearch & { client?: string };

export function validatePeriodSearch(
  search: Record<string, unknown>,
): PeriodSearch {
  const from = typeof search.from === "string" && isDate(search.from);
  const to = typeof search.to === "string" && isDate(search.to);
  return from && to && (search.to as string) >= (search.from as string)
    ? { from: search.from as string, to: search.to as string }
    : {};
}

export function validateReportSearch(
  search: Record<string, unknown>,
): ReportSearch {
  const client =
    typeof search.client === "string" &&
    /^(all|none|[0-9a-f-]{36})$/.test(search.client)
      ? search.client
      : undefined;
  return { ...validatePeriodSearch(search), client };
}

export function thisMonth(today: string) {
  return { from: firstOfMonth(today), to: lastOfMonth(today) };
}

export function lastMonth(today: string) {
  const last = addDays(firstOfMonth(today), -1);
  return { from: firstOfMonth(last), to: last };
}
