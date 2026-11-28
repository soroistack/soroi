import type { OverviewRow } from "~/features/stats/stats";
import { summarizeTrend } from "~/features/stats/stats";

// Made-up apps for the landing page. Fixed numbers, so the server and the browser draw the same chart.
const apps: [string, string, string, number[], number][] = [
  [
    "Shop",
    "shop.example",
    "Clients",
    [410, 432, 398, 452, 470, 388, 360, 420, 445, 438, 470, 492, 401, 377],
    7,
  ],
  [
    "Docs",
    "docs.example",
    "Products",
    [190, 202, 185, 210, 220, 160, 150, 205, 214, 230, 238, 251, 190, 182],
    3,
  ],
  [
    "Launch",
    "launch.example",
    "Products",
    [42, 40, 45, 38, 44, 36, 41, 39, 120, 310, 260, 190, 170, 158],
    9,
  ],
  [
    "Café",
    "cafe.example",
    "Clients",
    [88, 92, 95, 101, 140, 152, 90, 86, 91, 97, 99, 138, 149, 88],
    2,
  ],
  [
    "Bikes",
    "bikes.example",
    "Clients",
    [160, 170, 165, 172, 168, 150, 140, 120, 96, 88, 82, 79, 70, 66],
    1,
  ],
  [
    "Recipes",
    "recipes.example",
    "Side projects",
    [35, 38, 33, 40, 42, 37, 36, 39, 41, 38, 44, 40, 42, 39],
    0,
  ],
];

export const landingRows: OverviewRow[] = apps.map(
  ([name, domain, tag, daily, live]) => ({
    id: domain,
    name,
    domain,
    tag,
    live,
    daily,
    ...summarizeTrend(daily),
  }),
);
