import {
  dayOfMonth,
  daysBetween,
  daysInMonth,
  monthEnd,
  monthStart,
} from "~/features/clock/days";

export type PaceState = "no-budget" | "on-track" | "ahead" | "over";

export type MonthPace = {
  budget: number;
  spent: number;
  // The daily budgets of the campaigns that run today, added up.
  activeDaily: number;
  // Spent so far plus what the active campaigns can still spend: the most the month can cost.
  forecast: number;
  // What an even pace would have spent by now.
  expectedByNow: number;
  state: PaceState;
};

// Days left in the month, today's rest included.
export function remainingDays(today: string, fraction: number) {
  return daysInMonth(today) - (dayOfMonth(today) - 1 + fraction);
}

// Days a campaign still runs in the month of `month`, today's rest included. It can start later or
// end sooner than the month. `today` and `fraction` are the ad account's.
export function runningDays(
  campaign: { startDay: string; endDay: string | null },
  month: string,
  today: string,
  fraction: number,
) {
  const start = monthStart(month);
  const end = monthEnd(month);
  const first = campaign.startDay > start ? campaign.startDay : start;
  const last = campaign.endDay && campaign.endDay < end ? campaign.endDay : end;
  if (last < first || last < today) return 0;
  return today < first
    ? daysBetween(first, last) + 1
    : daysBetween(today, last) + 1 - fraction;
}

export function monthPace(input: {
  budget: number;
  spent: number;
  activeDaily: number;
  // What the active campaigns can still spend this month.
  remaining: number;
  today: string;
  fraction: number;
}): MonthPace {
  const total = daysInMonth(input.today);
  const left = remainingDays(input.today, input.fraction);
  const forecast = Math.round(input.spent + input.remaining);
  const expectedByNow = Math.round((input.budget * (total - left)) / total);
  const state: PaceState =
    input.budget === 0
      ? "no-budget"
      : forecast > input.budget
        ? "over"
        : input.spent > expectedByNow * 1.1
          ? "ahead"
          : "on-track";
  return {
    budget: input.budget,
    spent: input.spent,
    activeDaily: input.activeDaily,
    forecast,
    expectedByNow,
    state,
  };
}
