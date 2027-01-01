import type { Device } from "~/features/ingest/ingest";
import { browserOf, deviceOf, parsePage } from "~/features/ingest/ingest";

interface OwnVisit {
  page: string;
  source: string;
  device: Device;
  browser: string;
  // A real id is a hash with a secret of the day. These two only look like one.
  ids: [string, string];
}

let visit: OwnVisit | null = null;

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(17));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .slice(0, 22);
}

// What Analytics would keep of the visit to this page. It is read in the browser and stays there.
export function ownVisit() {
  if (visit) return visit;
  const page = parsePage({
    n: "pageview",
    u: location.href,
    r: document.referrer,
    e: true,
  });
  visit = {
    page: page?.path ?? "/",
    source: [page?.utmSource, page?.referrerHost].find(Boolean) ?? "Direct",
    device: deviceOf(navigator.userAgent),
    browser: browserOf(navigator.userAgent),
    ids: [randomId(), randomId()],
  };
  return visit;
}
