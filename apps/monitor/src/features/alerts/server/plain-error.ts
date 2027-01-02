import type { event, issue } from "~/platform/schema";

type Issue = typeof issue.$inferSelect;
type Event = typeof event.$inferSelect;

const KNOWN: [RegExp, string][] = [
  [
    /dynamically imported module|module script failed/i,
    "part of a page did not load",
  ],
  [/React error #(418|423|425)|hydrat/i, "a page did not load cleanly"],
  [
    /terminating connection|Connection terminated/i,
    "the database connection was lost",
  ],
  [/^Failed query/i, "a database query failed"],
  [/Failed to fetch|fetch failed|Load failed/i, "a request got no answer"],
  [/(answered|API) 5\d\d/, "another server did not answer"],
  [/Maximum call stack/i, "the code got stuck in a loop"],
  [/timed? ?out/i, "something took too long"],
  [/ is not set$/, "a setting is missing"],
  [/No space left/i, "the disk is full"],
];

function usual(item: Issue, latest: Event | undefined) {
  if (item.title === "panic") return "the app crashed";
  if (latest?.platform === "rust") return "something went wrong in the app";
  if (latest?.platform === "javascript") return "something broke on a page";
  if (latest?.request) return "the server could not answer a request";
  return "something went wrong on the server";
}

function pageName(url: string | undefined) {
  if (!url) return "";
  const path = url.replace(/^https?:\/\/[^/]+/, "").replace(/[?#].*/, "");
  if (path === "" || path === "/") return " (front page)";
  return ` (${path.length > 45 ? `${path.slice(0, 42)}...` : path})`;
}

export function plainError(item: Issue, latest: Event | undefined) {
  const known = KNOWN.find(([pattern]) =>
    pattern.test(item.subtitle || item.title),
  );
  return known?.[1] ?? usual(item, latest);
}

export function plainErrorWithPage(item: Issue, latest: Event | undefined) {
  return `${plainError(item, latest)}${pageName(latest?.request?.url)}`;
}
