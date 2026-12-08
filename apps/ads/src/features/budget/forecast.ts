import { dayOfMonth, daysInMonth } from "~/features/clock/days";

export type PaceState = "no-budget" | "on-track" | "ahead" | "over";

export type MonthPace = {
  budget: number;
  spent: number;
  // The daily budgets of the active campaigns, added up.
  activeDaily: number;
  // Spent so far plus every active daily budget for the rest of the month: the most the month can cost.
  forecast: number;
  // What an even pace would have spent by now.
  expectedByNow: number;
  state: PaceState;
};

// Days left in the month, today's rest included.
export function remainingDays(today: string, fraction: number) {
  return daysInMonth(today) - (dayOfMonth(today) - 1 + fraction);
}

export function monthPace(input: {
  budget: number;
  spent: number;
  activeDaily: number;
  today: string;
  fraction: number;
}): MonthPace {
  const total = daysInMonth(input.today);
  const left = remainingDays(input.today, input.fraction);
  const forecast = Math.round(input.spent + input.activeDaily * left);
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

// How a change of the active daily budgets moves the month's forecast.
export function forecastShift(dailyDelta: number, daysLeft: number) {
  return Math.round(dailyDelta * daysLeft);
}
