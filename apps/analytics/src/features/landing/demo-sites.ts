import type { CompareSeries } from "~/features/stats/components/CompareChart";
import type { OverviewRow } from "~/features/stats/stats";
import { seriesColor } from "~/features/stats/components/CompareChart";
import { dayKeys, summarizeTrend, TREND_DAYS } from "~/features/stats/stats";

function siteRow(name: string, domain: string, daily: number[]): OverviewRow {
  return {
    id: domain,
    name,
    domain,
    tag: "",
    live: 0,
    daily,
    ...summarizeTrend(daily),
  };
}

export const heroDays = dayKeys(new Date("2026-12-18T12:00:00Z"), TREND_DAYS);
export const SAUNA = "adrusaun.ee";
export const QUIET_DAY = 12;
// The café had 152 visitors on a Sunday, so the axis ends at 160 the whole time. On 160 the
// line of the sauna reaches the top of the chart, where the thread from the title waits.
export const BUSY_DAY = 160;

export function heroSeries(today: number): CompareSeries[] {
  return [
    siteRow(
      "Kohvik Kajakas",
      "kohvikkajakas.ee",
      [131, 148, 58, 62, 66, 71, 94, 139, 152, 61, 57, 68, 73, 97],
    ),
    siteRow(
      "Adru saun",
      SAUNA,
      [14, 16, 9, 11, 8, 12, 10, 15, 13, 9, 12, 10, 11].concat(today),
    ),
    siteRow(
      "Liisi savi",
      "liisisavi.ee",
      [26, 31, 12, 9, 14, 11, 17, 24, 29, 10, 13, 12, 15, 19],
    ),
    siteRow(
      "Jaani puud",
      "jaanipuud.ee",
      [6, 4, 9, 12, 8, 7, 11, 5, 6, 10, 14, 9, 13, 12],
    ),
    siteRow(
      "Raamaturing",
      "raamaturing.ee",
      [3, 5, 4, 2, 21, 6, 3, 4, 2, 5, 3, 24, 7, 4],
    ),
    siteRow(
      "Rannakino",
      "rannakino.ee",
      [52, 38, 11, 14, 17, 26, 47, 55, 41, 12, 15, 16, 29, 44],
    ),
  ].map((row) => ({ row, values: row.daily }));
}

// The sources of the sauna for the seven days that end on the busy one.
export const heroSources = [
  { key: "jaan", label: "jaan", value: 118 },
  { key: "google.com", label: "google.com", value: 49 },
  { key: "Direct", label: "Direct", value: 41 },
  { key: "liis", label: "liis", value: 22 },
];

export const autumnDays = dayKeys(new Date("2026-11-27T12:00:00Z"), TREND_DAYS);
export const autumnSites = [
  siteRow(
    "Kohvik Kajakas",
    "kohvikkajakas.ee",
    [138, 144, 61, 58, 66, 70, 92, 141, 136, 57, 63, 64, 69, 95],
  ),
  siteRow(
    "Adru saun",
    SAUNA,
    [15, 13, 9, 10, 11, 9, 12, 14, 15, 10, 8, 11, 10, 13],
  ),
  siteRow(
    "Liisi savi",
    "liisisavi.ee",
    [28, 27, 14, 12, 13, 15, 18, 25, 29, 13, 11, 14, 13, 17],
  ),
  siteRow(
    "Jaani puud",
    "jaanipuud.ee",
    [6, 5, 7, 6, 8, 7, 9, 10, 12, 11, 14, 17, 16, 21],
  ),
  siteRow(
    "Raamaturing",
    "raamaturing.ee",
    [4, 5, 4, 5, 6, 5, 4, 5, 4, 4, 5, 6, 5, 4],
  ),
  siteRow(
    "Rannakino",
    "rannakino.ee",
    [48, 45, 34, 33, 36, 39, 46, 50, 44, 32, 35, 35, 40, 47],
  ),
];

const names = [...autumnSites].sort((a, b) => a.name.localeCompare(b.name));

// Colors follow the site name, like on the overview.
export function demoColor(id: string) {
  return seriesColor(names.findIndex((row) => row.id === id));
}
