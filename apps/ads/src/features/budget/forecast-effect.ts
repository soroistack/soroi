import type { Platform } from "~/features/platforms/platform";
import type { MonthData } from "~/platform/router-types";
import { forecastShift } from "~/features/budget/forecast";

export type ForecastEffect = {
  platform: Platform;
  before: number;
  after: number;
  budget: number;
  over: boolean;
};

// How a change of one platform's active daily budgets moves that platform's month forecast.
export function forecastEffect(
  month: MonthData,
  platform: Platform,
  dailyDelta: number,
): ForecastEffect | null {
  const row = month.platforms.find((item) => item.platform === platform);
  if (!row || dailyDelta === 0) return null;
  const after = row.forecast + forecastShift(dailyDelta, month.daysLeft);
  return {
    platform,
    before: row.forecast,
    after,
    budget: row.budget,
    over: row.budget > 0 && after > row.budget,
  };
}
