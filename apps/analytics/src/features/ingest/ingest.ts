import { z } from "zod/v4";

// The body the script sends. Short keys keep the beacon small.
// s is the site id from the script tag. k is a Soroi public key from the soroi package; with it, s is optional.
export const eventBody = z.object({
  s: z.string().max(64).nullish(),
  k: z.string().max(100).nullish(),
  n: z.literal("pageview"),
  u: z.string().max(2000),
  r: z.string().max(2000).nullish(),
  e: z.boolean().optional(),
});

export type EventBody = z.infer<typeof eventBody>;

const botPattern =
  /bot|crawl|spider|slurp|scrape|headless|lighthouse|pagespeed|preview|monitor|uptime|curl|wget|python|axios|node-fetch|go-http|java\/|httpclient|okhttp|phantom|puppeteer|playwright/i;

export function isBot(userAgent: string) {
  return userAgent.length < 10 || botPattern.test(userAgent);
}

export type Device = "desktop" | "mobile" | "tablet";

export function deviceOf(userAgent: string): Device {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(userAgent)) {
    return "tablet";
  }
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(userAgent)) {
    return "mobile";
  }
  return "desktop";
}

// Order matters: Edge and Opera also say Chrome, and Chrome also says Safari.
export function browserOf(userAgent: string) {
  if (userAgent.includes("Edg/")) return "Edge";
  if (/OPR\/|Opera/.test(userAgent)) return "Opera";
  if (userAgent.includes("Firefox/")) return "Firefox";
  if (/Chrome\/|CriOS\//.test(userAgent)) return "Chrome";
  if (userAgent.includes("Safari/")) return "Safari";
  return "Other";
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function parsePage(body: EventBody) {
  let page: URL;
  try {
    page = new URL(body.u);
  } catch {
    return null;
  }
  const host = page.hostname.toLowerCase().replace(/^www\./, "");
  const referrer = body.r ? hostOf(body.r) : "";
  // A visit from the site itself (a reload, a link inside the site) is not an entry and has no source.
  const external = referrer !== "" && referrer !== host;
  const query = page.searchParams;
  return {
    host,
    path: page.pathname.slice(0, 500) || "/",
    referrerHost: external ? referrer : "",
    entry: Boolean(body.e) && (external || referrer === ""),
    utmSource: (query.get("utm_source") ?? "").slice(0, 100),
    utmMedium: (query.get("utm_medium") ?? "").slice(0, 100),
    utmCampaign: (query.get("utm_campaign") ?? "").slice(0, 100),
  };
}

// A page on the site's domain or one of its subdomains.
export function hostBelongsTo(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

export function isLocalHost(host: string) {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

// The visitor's address: the first proxy hop, or the direct peer.
export function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return headers.get("x-real-ip") ?? "";
}

// Proxies such as Cloudflare or Caddy with a GeoIP module set one of these.
export function countryOf(headers: Headers) {
  const code =
    headers.get("cf-ipcountry") ?? headers.get("x-country-code") ?? "";
  return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : "";
}
