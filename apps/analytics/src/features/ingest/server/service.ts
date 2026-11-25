import type { EventBody } from "~/features/ingest/ingest";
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
import { getSiteDomain } from "~/features/sites/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

export type IngestResult =
  | { ok: true }
  | { ok: false; reason: "bot" | "bad_page" | "unknown_site" | "wrong_host" };

export async function recordEvent(
  body: EventBody,
  headers: Headers,
  now = new Date(),
): Promise<IngestResult> {
  const userAgent = headers.get("user-agent") ?? "";
  if (isBot(userAgent)) return { ok: false, reason: "bot" };
  const page = parsePage(body);
  if (!page) return { ok: false, reason: "bad_page" };
  const site = /^[0-9a-f-]{36}$/i.test(body.s)
    ? await getSiteDomain(body.s)
    : null;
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
