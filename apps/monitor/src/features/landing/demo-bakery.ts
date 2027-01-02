import type { ExceptionInfo } from "~/features/events/event-types";
import type { DayBar } from "~/features/history/days";
import { addDays } from "~/features/history/days";
import { fromLocalInput } from "~/features/time/format";

// The story of the page: Mari takes the rhubarb cake off the menu of the family bakery, but
// the order page still looks for it. It fails from 14:02 to 14:21 on 27 June.
export const BAKERY = "Tamme Pagar";
export const ORDER_PAGE = "Order page";
export const ORDER_URL = "https://tammepagar.ee/tellimus";
export const PROJECT = "bakery-web";

const minutes = (clock: string) => {
  const [hour, minute] = clock.split(":").map(Number);
  return hour! * 60 + minute!;
};

// A time of that day on the visitor's own clock, so every visitor reads the same story.
// It is this year's 27 June, because the app writes the year after dates of other years.
export function onTheDay(clock: string, zone: string, seconds = 0) {
  const year = new Date().getFullYear();
  const start = fromLocalInput(`${year}-06-27T00:00`, zone)!;
  return new Date(start.getTime() + (minutes(clock) * 60 + seconds) * 1000);
}

export function checkRow(
  id: number,
  checkedAt: Date,
  result: "up" | "slow" | "fail",
  responseMs: number,
) {
  return {
    id,
    checkedAt,
    result,
    state: "operational",
    statusCode: result === "fail" ? 500 : 200,
    responseMs,
    error: null,
  };
}

export const issue = {
  title: "TypeError",
  subtitle: "Cannot read properties of undefined (reading 'name')",
  firstRelease: "web@4c1e9d7",
};

const PAGE = "src/order-page.js";

export const exception: ExceptionInfo = {
  type: issue.title,
  message: issue.subtitle,
  frames: [
    {
      file: PAGE,
      function: "cakeRow",
      line: 7,
      column: 22,
      inApp: true,
      context: {
        pre: [
          'const TOP = ["kringel", "rabarber"];',
          "",
          "function cakeRow(menu, id) {",
          "  const cake = menu.get(id);",
        ],
        line: "  return `<li>${cake.name}</li>`;",
        post: ["}"],
      },
    },
    {
      file: "<anonymous>",
      function: "Array.map",
      line: null,
      column: null,
      inApp: false,
      context: null,
    },
    {
      file: PAGE,
      function: "orderPage",
      line: 11,
      column: 20,
      inApp: true,
      context: {
        pre: ["export function orderPage(menu) {"],
        line: "  const rows = TOP.map((id) => cakeRow(menu, id));",
        post: [
          '  return layout("Tellimus", `<ul>${rows.join("")}</ul>`);',
          "}",
        ],
      },
    },
    {
      file: "src/server.js",
      function: "GET /tellimus",
      line: 18,
      column: 12,
      inApp: true,
      context: {
        pre: ['app.get("/tellimus", async (request, response) => {'],
        line: "  response.send(orderPage(await readMenu()));",
        post: ["});"],
      },
    },
    {
      file: "node_modules/router/lib/layer.js",
      function: "Layer.handleRequest",
      line: 152,
      column: 17,
      inApp: false,
      context: null,
    },
    {
      file: "node_modules/router/lib/route.js",
      function: "next",
      line: 157,
      column: 13,
      inApp: false,
      context: null,
    },
  ],
};

export const incidentTitle = "The order page does not open";

export const firstUpdate = (zone: string) => ({
  id: "first",
  status: "investigating" as const,
  body: "You cannot order cakes right now. We are looking for the reason.",
  createdAt: onTheDay("14:05", zone),
});

const BAD_DAY = "2026-06-27";
const CHECKS_PER_DAY = 1440;
const FAILED = 38;
// 19 minutes of checks every 30 seconds instead of every minute.
const BAD_DAY_CHECKS = CHECKS_PER_DAY + FAILED / 2;

export const uptimeAfter = (days: number) =>
  1 - FAILED / (CHECKS_PER_DAY * (days - 1) + BAD_DAY_CHECKS);

// The 90 bars of the order page, with the bad day `after` days before the last one.
export function orderPageBars(after: number, fell = true): DayBar[] {
  return Array.from({ length: 90 }, (_, index) => {
    const back = 89 - index;
    const bad = fell && back === after;
    return {
      day: addDays(BAD_DAY, after - back),
      state: bad ? "down" : "operational",
      uptime: bad ? 1 - FAILED / BAD_DAY_CHECKS : 1,
    };
  });
}
