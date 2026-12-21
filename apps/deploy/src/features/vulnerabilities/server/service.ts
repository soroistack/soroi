import type { FeedSource } from "~/features/vulnerabilities/server/feed-sources";
import type {
  Patch,
  StoredAlert,
} from "~/features/vulnerabilities/server/patches";
import type {
  RecentVulnerabilities,
  VulnerabilityAlert,
  VulnerabilityPage,
} from "~/features/vulnerabilities/vulnerabilities";
import type { DbOrTx } from "~/platform/db";
import type { VulnerabilityFeeds } from "~/providers/vulnerability-feeds/feeds";
import { and, desc, eq, gte, lt } from "drizzle-orm";
import { feedSources } from "~/features/vulnerabilities/server/feed-sources";
import {
  fixReleasedAt,
  patchTone,
  toPatchView,
} from "~/features/vulnerabilities/server/patch-view";
import {
  groupAlerts,
  isCritical,
} from "~/features/vulnerabilities/server/patches";
import {
  VulnerabilityAlertRow,
  VulnerabilityFeedItem,
  VulnerabilityNotice,
  VulnerabilityRelease,
  VulnerabilityScan,
  VulnerabilityVisit,
} from "~/features/vulnerabilities/server/schema";
import {
  formatPatchMessage,
  sendTelegram,
} from "~/features/vulnerabilities/server/telegram";
import { WATCHED_PRODUCTS } from "~/features/vulnerabilities/server/watch-list";
import { severityRank } from "~/features/vulnerabilities/vulnerabilities";

export { sendTelegram } from "~/features/vulnerabilities/server/telegram";

const DAY_MS = 24 * 60 * 60_000;
// The page and the first scan cover this many days.
export const WINDOW_DAYS = 30;
// Home shows the critical patches of this many days, at most this many of them.
const RECENT_DAYS = 7;
const RECENT_LIMIT = 3;
// Visits less than this far apart are one visit, so a reload keeps the same patches marked new.
const VISIT_GAP_MS = 30 * 60_000;
// A release tag that does not exist yet is checked again after this long.
const RELEASE_RETRY_MS = 6 * 60 * 60_000;

export interface VulnerabilityDeps {
  feeds: VulnerabilityFeeds;
  fetchFn: typeof fetch;
  githubToken: string;
  telegram: { token: string; chatId: string } | null;
  baseUrl: string;
  now: () => Date;
}

async function seenIds(db: DbOrTx, source: string) {
  const rows = await db
    .select({ itemId: VulnerabilityFeedItem.itemId })
    .from(VulnerabilityFeedItem)
    .where(eq(VulnerabilityFeedItem.source, source));
  return new Set(rows.map((r) => r.itemId));
}

async function markSeen(db: DbOrTx, source: string, ids: string[]) {
  for (let i = 0; i < ids.length; i += 1000) {
    const chunk = ids.slice(i, i + 1000);
    if (chunk.length)
      await db
        .insert(VulnerabilityFeedItem)
        .values(chunk.map((itemId) => ({ source, itemId })))
        .onConflictDoNothing();
  }
}

// New items of one feed. On a feed's first scan, items older than the window are only recorded, and the
// rest go to the page without a Telegram message ("quiet"): the feeds hold months of history.
async function readFeed(db: DbOrTx, source: FeedSource, now: Date) {
  const entries = await source.entries();
  const seen = await seenIds(db, source.name);
  const first = seen.size === 0;
  const unseen = entries.filter((e) => !seen.has(e.id));
  const windowStart = now.getTime() - WINDOW_DAYS * DAY_MS;
  const skipped = first
    ? unseen.filter((e) => !(Date.parse(e.date) >= windowStart))
    : [];
  await markSeen(
    db,
    source.name,
    skipped.map((e) => e.id),
  );
  const pending = unseen.filter((e) => !skipped.includes(e));
  const alerts: VulnerabilityAlert[] = [];
  // 16 at a time. A failed item stays unseen, so the next scan tries it again.
  for (let i = 0; i < pending.length; i += 16) {
    const batch = pending.slice(i, i + 16);
    const results = await Promise.allSettled(
      batch.map(async (e) => e.alerts()),
    );
    const done: string[] = [];
    results.forEach((r, j) => {
      const entry = batch[j];
      if (!entry) return;
      if (r.status === "rejected") {
        console.warn(
          `vulnerabilities: ${source.name} ${entry.id} failed`,
          r.reason,
        );
        return;
      }
      alerts.push(...r.value);
      done.push(entry.id);
    });
    await markSeen(db, source.name, done);
  }
  return { alerts, quiet: first };
}

const isCve = (a: VulnerabilityAlert) =>
  a.kind === "cve" || a.kind === "advisory";

// One alert per CVE: a CVE that both CVE.org and a GitHub advisory list counts once. An exploited report
// for a CVE in the same scan marks that CVE alert instead of standing alone.
export function dedupe(alerts: VulnerabilityAlert[], knownCves: Set<string>) {
  const exploited = new Set(
    alerts
      .filter((a) => a.kind === "exploited")
      .map((a) => `${a.watch}|${a.id}`),
  );
  const merged = new Set<string>();
  for (const a of alerts.filter(isCve))
    for (const c of a.cves)
      if (exploited.has(`${a.watch}|${c}`)) {
        a.exploited = true;
        merged.add(`${a.watch}|${c}`);
      }
  return alerts.filter((a) => {
    if (a.kind === "exploited" && merged.has(`${a.watch}|${a.id}`))
      return false;
    if (!isCve(a)) return true;
    if (a.cves.length && a.cves.every((c) => knownCves.has(c))) return false;
    for (const c of a.cves) knownCves.add(c);
    return true;
  });
}

async function storedAlerts(db: DbOrTx, now: Date): Promise<StoredAlert[]> {
  const rows = await db
    .select({
      alert: VulnerabilityAlertRow.alert,
      addedAt: VulnerabilityAlertRow.addedAt,
    })
    .from(VulnerabilityAlertRow)
    .where(
      gte(
        VulnerabilityAlertRow.publishedAt,
        new Date(now.getTime() - WINDOW_DAYS * DAY_MS),
      ),
    );
  return rows.map((r) => ({ ...r.alert, addedAt: r.addedAt.toISOString() }));
}

async function releaseDates(db: DbOrTx) {
  const rows = await db
    .select({
      key: VulnerabilityRelease.key,
      releasedAt: VulnerabilityRelease.releasedAt,
    })
    .from(VulnerabilityRelease);
  return new Map(rows.map((r) => [r.key, r.releasedAt?.toISOString() ?? null]));
}

// The release date of each fixed version of the critical patches, from the product's release tag.
async function resolveReleases(
  db: DbOrTx,
  deps: VulnerabilityDeps,
  patches: Patch[],
) {
  const now = deps.now();
  const known = await db
    .select({
      key: VulnerabilityRelease.key,
      releasedAt: VulnerabilityRelease.releasedAt,
      checkedAt: VulnerabilityRelease.checkedAt,
    })
    .from(VulnerabilityRelease);
  const byKey = new Map(known.map((r) => [r.key, r]));
  for (const p of patches) {
    const product = WATCHED_PRODUCTS.find((w) => w.name === p.watch);
    if (!product?.release) continue;
    for (const version of (p.fix ?? "").split(", ").filter(Boolean)) {
      const key = `${p.watch}@${version}`;
      const hit = byKey.get(key);
      if (
        hit &&
        (hit.releasedAt ||
          now.getTime() - hit.checkedAt.getTime() < RELEASE_RETRY_MS)
      )
        continue;
      const result = await deps.feeds.tagCommitDate(
        product.release.repo,
        product.release.tag(version),
        deps.githubToken,
      );
      // Rate limited: try again on the next scan, without recording a wrong "no such tag".
      if (!result.ok && result.reason === "rate-limited") return;
      const releasedAt = result.ok ? new Date(result.date) : null;
      await db
        .insert(VulnerabilityRelease)
        .values({ key, releasedAt, checkedAt: now })
        .onConflictDoUpdate({
          target: VulnerabilityRelease.key,
          set: { releasedAt, checkedAt: now },
        });
      byKey.set(key, { key, releasedAt, checkedAt: now });
    }
  }
}

// Reads every feed, stores new alerts for watched products, looks up release dates and sends Telegram
// messages for new critical patches. The background job runs it every 30 minutes.
export async function runVulnerabilityScan(
  db: DbOrTx,
  deps: VulnerabilityDeps,
) {
  const now = deps.now();
  const known = await storedAlerts(db, now);
  const knownCves = new Set(known.filter(isCve).flatMap((a) => a.cves));
  const fresh: VulnerabilityAlert[] = [];
  const quiet = new Set<VulnerabilityAlert>();
  for (const source of feedSources(deps.feeds, deps.githubToken)) {
    try {
      const result = await readFeed(db, source, now);
      fresh.push(...result.alerts);
      if (result.quiet) for (const a of result.alerts) quiet.add(a);
    } catch (error) {
      console.warn(`vulnerabilities: feed ${source.name} failed`, error);
    }
  }

  const kept = dedupe(fresh, knownCves);
  for (let i = 0; i < kept.length; i += 500) {
    const chunk = kept.slice(i, i + 500);
    if (chunk.length)
      await db
        .insert(VulnerabilityAlertRow)
        .values(
          chunk.map((a) => ({
            key: `${a.watch}|${a.kind}|${a.id}`,
            alert: a,
            publishedAt: new Date(a.date),
            addedAt: now,
          })),
        )
        .onConflictDoNothing();
  }

  const all = await storedAlerts(db, now);
  const critical = groupAlerts(all).filter(isCritical);
  await resolveReleases(db, deps, critical);

  if (deps.telegram) {
    const releases = await releaseDates(db);
    const loud = kept.filter((a) => !quiet.has(a));
    const fresher = groupAlerts(
      loud.map((a) => ({ ...a, addedAt: now.toISOString() })),
    ).filter(isCritical);
    const sent = await db
      .select({ patchKey: VulnerabilityNotice.patchKey })
      .from(VulnerabilityNotice);
    const sentKeys = new Set(sent.map((s) => s.patchKey));
    for (const p of fresher) {
      if (sentKeys.has(p.key)) continue;
      const url = `${deps.baseUrl}/vulnerabilities?patch=${encodeURIComponent(p.lead.id)}`;
      const result = await sendTelegram(
        deps.fetchFn,
        deps.telegram,
        formatPatchMessage(p, fixReleasedAt(p, releases), url),
      );
      if (!result.ok) {
        console.warn(
          `vulnerabilities: Telegram refused a message (${result.reason})`,
        );
        continue;
      }
      await db
        .insert(VulnerabilityNotice)
        .values({ patchKey: p.key })
        .onConflictDoNothing();
    }
  }

  await db
    .delete(VulnerabilityAlertRow)
    .where(
      lt(
        VulnerabilityAlertRow.publishedAt,
        new Date(now.getTime() - WINDOW_DAYS * DAY_MS),
      ),
    );
  // The CVE delta log covers 30 days, so older CVE IDs never come back. Other feeds are short and stay.
  await db
    .delete(VulnerabilityFeedItem)
    .where(
      and(
        eq(VulnerabilityFeedItem.source, "cve"),
        lt(VulnerabilityFeedItem.seenAt, new Date(now.getTime() - 45 * DAY_MS)),
      ),
    );
  await db
    .delete(VulnerabilityScan)
    .where(
      lt(VulnerabilityScan.finishedAt, new Date(now.getTime() - 7 * DAY_MS)),
    );
  await db.insert(VulnerabilityScan).values({ finishedAt: now });
  return { alerts: kept.length };
}

// Records this visit and returns the previous one. Requests less than 30 minutes apart are one visit,
// so a reload keeps the same patches marked new. The first visit marks nothing new.
async function recordVisit(db: DbOrTx, userId: string, now: Date) {
  const [row] = await db
    .select()
    .from(VulnerabilityVisit)
    .where(eq(VulnerabilityVisit.userId, userId));
  if (!row) {
    await db
      .insert(VulnerabilityVisit)
      .values({ userId, lastSeenAt: now, previousVisitAt: null })
      .onConflictDoNothing();
    return null;
  }
  const newVisit = now.getTime() - row.lastSeenAt.getTime() > VISIT_GAP_MS;
  const previousVisitAt = newVisit ? row.lastSeenAt : row.previousVisitAt;
  await db
    .update(VulnerabilityVisit)
    .set({ lastSeenAt: now, previousVisitAt })
    .where(eq(VulnerabilityVisit.userId, userId));
  return previousVisitAt;
}

// Every critical patch of the last 30 days, one per product line. New ones (since the previous visit) first.
// The critical patches with the fields the fix status needs, without recording a visit.
export async function listPatchCards(db: DbOrTx, now: Date) {
  return groupAlerts(await storedAlerts(db, now))
    .filter(isCritical)
    .map((p) => ({
      id: p.lead.id,
      watch: p.watch,
      fix: p.fix,
      distro: p.distro.map((d) => ({ name: d.watch, fix: d.fix })),
    }));
}

// For Home. Does not record a visit: only opening the vulnerabilities page marks patches as seen.
export async function getRecentVulnerabilities(
  db: DbOrTx,
  now: Date,
): Promise<RecentVulnerabilities> {
  const since = now.getTime() - RECENT_DAYS * DAY_MS;
  const patches = groupAlerts(await storedAlerts(db, now))
    .filter(isCritical)
    .filter((p) => Date.parse(p.date) >= since)
    .sort(
      (a, b) =>
        Number(b.exploited || b.malware) - Number(a.exploited || a.malware) ||
        b.date.localeCompare(a.date),
    );
  return {
    patches: patches.slice(0, RECENT_LIMIT).map((p) => ({
      id: p.lead.id,
      watch: p.watch,
      tone: patchTone(p),
      title: p.lead.title,
      fix: p.fix,
      publishedAt: p.published,
    })),
    more: Math.max(0, patches.length - RECENT_LIMIT),
  };
}

export async function getVulnerabilityPage(
  db: DbOrTx,
  userId: string,
  now: Date,
): Promise<VulnerabilityPage> {
  const previous = await recordVisit(db, userId, now);
  const patches = groupAlerts(await storedAlerts(db, now)).filter(isCritical);
  const releases = await releaseDates(db);
  const isNew = (p: Patch) =>
    !!previous && Date.parse(p.addedAt) > previous.getTime();
  const sorted = [...patches].sort(
    (a, b) =>
      Number(isNew(b)) - Number(isNew(a)) ||
      Number(b.exploited || b.malware) - Number(a.exploited || a.malware) ||
      severityRank(b.severity) - severityRank(a.severity) ||
      b.addedAt.localeCompare(a.addedAt),
  );
  const [lastScan] = await db
    .select({ finishedAt: VulnerabilityScan.finishedAt })
    .from(VulnerabilityScan)
    .orderBy(desc(VulnerabilityScan.finishedAt))
    .limit(1);
  return {
    patches: sorted.map((p) => toPatchView(p, releases, isNew(p))),
    newCount: sorted.filter(isNew).length,
    previousVisitAt: previous?.toISOString() ?? null,
    checkedAt: lastScan?.finishedAt.toISOString() ?? null,
  };
}
