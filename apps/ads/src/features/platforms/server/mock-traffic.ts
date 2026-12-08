import { isWeekend } from "~/features/clock/days";
import { seeded } from "~/features/platforms/server/mock-random";

export type TrafficProfile = {
  id: string;
  dailyBudget: number;
  cpc: number;
  ctrBp: number;
  resultBp: number;
};

export type DayTraffic = {
  spend: number;
  impressions: number;
  clicks: number;
  results: number;
};

// Made-up traffic of one campaign on one day. A full day spends 78-98% of the budget, weekends less.
// `share` is the part of the day that has passed, for today.
export function dayTraffic(
  profile: TrafficProfile,
  day: string,
  share = 1,
): DayTraffic {
  const seed = `${profile.id}:${day}`;
  const pace = (0.78 + 0.2 * seeded(seed)) * (isWeekend(day) ? 0.8 : 1);
  const spend = Math.round(profile.dailyBudget * pace * share);
  const clicks = Math.round(
    (spend / profile.cpc) * (0.85 + 0.3 * seeded(`${seed}:c`)),
  );
  const impressions = Math.round((clicks * 10_000) / profile.ctrBp);
  const results = Math.round(
    ((clicks * profile.resultBp) / 10_000) * (0.7 + 0.6 * seeded(`${seed}:r`)),
  );
  return { spend, impressions, clicks, results };
}
