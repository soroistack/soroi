import type { CampaignStatus, Platform } from "~/features/platforms/platform";
import { monthPace, remainingDays } from "~/features/budget/forecast";

export const CURRENCY = "EUR";
export const TODAY = "2027-04-18";
export const MONTH_BUDGET = 140_000;
export const BUDGET_STEP = 200;

export type DemoCampaign = {
  id: string;
  platform: Platform;
  name: string;
  kind: string;
  spent: number;
  bookings: number;
  dailyBudget: number;
  status: CampaignStatus;
};

export const demoCampaigns: DemoCampaign[] = [
  {
    id: "service",
    platform: "google",
    name: "Spring service",
    kind: "Google search",
    spent: 31_840,
    bookings: 41,
    dailyBudget: 1_800,
    status: "active",
  },
  {
    id: "rides",
    platform: "meta",
    name: "Test rides on Saturday",
    kind: "Instagram",
    spent: 17_620,
    bookings: 22,
    dailyBudget: 1_000,
    status: "active",
  },
  {
    id: "used",
    platform: "google",
    name: "Used bikes",
    kind: "Google search",
    spent: 20_975,
    bookings: 19,
    dailyBudget: 1_200,
    status: "active",
  },
  {
    id: "kids",
    platform: "meta",
    name: "Bikes for kids",
    kind: "Facebook",
    spent: 13_890,
    bookings: 5,
    dailyBudget: 800,
    status: "active",
  },
];

const GOOGLE_DAYS = [
  2_610, 2_940, 2_480, 2_230, 2_870, 3_020, 2_950, 3_110, 3_040, 2_690, 2_410,
  3_060, 3_180, 3_090, 3_230, 3_150, 3_260, 3_495,
];
const META_DAYS = [
  1_520, 1_640, 1_910, 1_980, 1_470, 1_590, 1_630, 1_720, 1_840, 2_060, 2_110,
  1_560, 1_680, 1_710, 1_790, 1_850, 1_900, 1_550,
];

export const demoDays = Array.from({ length: 30 }, (_, index) => ({
  day: `2027-04-${String(index + 1).padStart(2, "0")}`,
  google: GOOGLE_DAYS[index] ?? 0,
  meta: META_DAYS[index] ?? 0,
}));

export const daysLeft = remainingDays(TODAY, 1);

export function demoPace(campaigns: DemoCampaign[], budget: number) {
  const spent = campaigns.reduce((sum, row) => sum + row.spent, 0);
  const activeDaily = campaigns
    .filter((row) => row.status === "active")
    .reduce((sum, row) => sum + row.dailyBudget, 0);
  return monthPace({
    budget,
    spent,
    activeDaily,
    remaining: activeDaily * daysLeft,
    today: TODAY,
    fraction: 1,
  });
}
