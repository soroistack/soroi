import type { EventBody } from "~/features/ingest/ingest";
import { checkProjectKey } from "@soroi/suite/project-keys";
import { identityPool } from "~/features/accounts/server/auth";
import {
  browserOf,
  clientIp,
  countryOf,
  deviceOf,
  hostBelongsTo,
  isBot,
  isLocalHost,
  parsePage,
} from "~/features/ingest/ingest";
import { saltFor } from "~/features/ingest/server/salt";
import { event } from "~/features/ingest/server/schema";
import { visitorId } from "~/features/ingest/server/visitor-id";
import { getSiteDomain, siteForKey } from "~/features/sites/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export type IngestResult =
  | { ok: true }
  | {
      ok: false;
      reason: "bot" | "bad_page" | "unknown_site" | "wrong_host" | "bad_key";
    };

type Page = NonNullable<ReturnType<typeof parsePage>>;
type SiteMatch = { id: string; domain: string } | "bad_key" | null;

function originHost(headers: Headers) {
  try {
    return new URL(headers.get("origin") ?? "").hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

// With a key, s may name a site of the key's workspace. Without s, the key's own site is used.
// A new site is made only when the browser's Origin is the page's host, so a copied key
// cannot make sites for other domains with a hand-written body.
async function siteForBody(
  body: EventBody,
  page: Page,
  headers: Headers,
): Promise<SiteMatch> {
  const siteId = body.s && /^[0-9a-f-]{36}$/i.test(body.s) ? body.s : null;
  if (!body.k) return siteId ? getSiteDomain(siteId) : null;
  const check = await checkProjectKey(
    (sql, params) => identityPool.query(sql, params),
    body.k,
    "analytics",
  );
  if (!check.ok) return "bad_key";
  if (siteId) {
    const named = await getSiteDomain(siteId);
    return named?.ownerId === check.key.workspaceId ? named : null;
  }
  if (isLocalHost(page.host) || originHost(headers) !== page.host) return null;
  return siteForKey(check.key, page.host);
}

export async function recordEvent(
  body: EventBody,
  headers: Headers,
  now = new Date(),
): Promise<IngestResult> {
  const userAgent = headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return { ok: false, reason: "bot" };
  const page = parsePage(body);
  if (!page) return { ok: false, reason: "bad_page" };
  const site = await siteForBody(body, page, headers);
  if (site === "bad_key") return { ok: false, reason: "bad_key" };
  if (!site) return { ok: false, reason: "unknown_site" };
  const localTest = env.APP_ENV === "development" && isLocalHost(page.host);
  if (!localTest && !hostBelongsTo(page.host, site.domain)) {
    return { ok: false, reason: "wrong_host" };
  }
  const salt = await saltFor(now);
  await db.insert(event).values({
    siteId: site.id,
    at: now,
    name: body.n,
    path: page.path,
    entry: page.entry,
    referrerHost: page.referrerHost,
    utmSource: page.utmSource,
    utmMedium: page.utmMedium,
    utmCampaign: page.utmCampaign,
    country: countryOf(headers),
    device: deviceOf(userAgent),
    browser: browserOf(userAgent),
    visitorId: visitorId(salt, site.id, clientIp(headers), userAgent),
  });
  return { ok: true };
}
