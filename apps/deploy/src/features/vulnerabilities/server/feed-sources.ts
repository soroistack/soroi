import type { VulnerabilityAlert } from "~/features/vulnerabilities/vulnerabilities";
import type {
  PackageAdvisory,
  PackageEcosystem,
} from "~/providers/vulnerability-feeds/advisory-feeds";
import type {
  CveRecord,
  CveVersionRange,
} from "~/providers/vulnerability-feeds/cve-org";
import type { VulnerabilityFeeds } from "~/providers/vulnerability-feeds/feeds";
import {
  MIN_DOWNLOADS,
  PACKAGE_ECOSYSTEMS,
  WATCHED_ARCH,
  WATCHED_PRODUCTS,
  WATCHED_UBUNTU,
} from "~/features/vulnerabilities/server/watch-list";
import { toSeverity } from "~/features/vulnerabilities/vulnerabilities";
import { cveRecordUrl } from "~/providers/vulnerability-feeds/cve-org";

// One feed item. alerts() runs only for items not seen before, so the slow work (a record fetch) happens once.
export interface FeedEntry {
  id: string;
  date: string;
  alerts: () => Promise<VulnerabilityAlert[]> | VulnerabilityAlert[];
}

export interface FeedSource {
  name: string;
  entries: () => Promise<FeedEntry[]>;
}

function shorten(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

// The sentence end must not be part of "...": vendors write "ALTER ..." inside sentences.
export function firstSentence(text: string, max = 240) {
  const clean = text.replace(/\s+/g, " ").trim();
  return shorten(
    /^.{20,}?[^.][.!?](\s|$)/.exec(clean)?.[0]?.trim() ?? clean,
    max,
  );
}

function versionRange(v: CveVersionRange) {
  const from = v.version === "0" || v.version === "*" ? "" : v.version;
  if (v.lessThan && v.lessThan !== "*")
    return from ? `${from} to <${v.lessThan}` : `<${v.lessThan}`;
  if (v.lessThanOrEqual)
    return from ? `${from} to ${v.lessThanOrEqual}` : `≤${v.lessThanOrEqual}`;
  return from;
}

function describeVersions(ranges: CveVersionRange[]) {
  const affected = ranges.filter((v) => v.status === "affected");
  const text = [...new Set(affected.map(versionRange).filter(Boolean))];
  // GitHub writes a range as one string: "< 6.4.6" or ">= 7.0.0, < 7.3.8". Read the fixes before the text is cut.
  const fixes = [
    ...new Set(
      affected.flatMap((v) =>
        v.lessThan && v.lessThan !== "*"
          ? [v.lessThan]
          : [...v.version.matchAll(/<\s*(v?\d[\w.]*)/g)].flatMap((m) =>
              m[1] ? [m[1]] : [],
            ),
      ),
    ),
  ];
  return {
    versions: text.length
      ? text.slice(0, 4).join(", ") + (text.length > 4 ? ", ..." : "")
      : undefined,
    fix: fixes.length ? fixes.join(", ") : undefined,
  };
}

// A CVE record becomes one alert per watched product it names.
export function alertsFromCve(
  record: CveRecord,
  date: string,
): VulnerabilityAlert[] {
  if (!record.published) return [];
  // GitHub-sourced CVEs open with "Laravel is a web application framework." That sentence says nothing.
  const description = record.description.replace(
    /^[^.]{0,80} is an? [^.]{0,80}\.\s+/,
    "",
  );
  return WATCHED_PRODUCTS.flatMap((p) => {
    const hits = record.affected.filter((a) =>
      a.labels.some((l) => p.product.test(l)),
    );
    if (!hits.length) return [];
    return [
      {
        watch: p.name,
        kind: "cve" as const,
        id: record.id,
        title: record.title
          ? shorten(record.title.trim(), 120)
          : firstSentence(description, 120),
        detail: record.title ? firstSentence(description) : undefined,
        severity: toSeverity(record.baseSeverity),
        url: `https://www.cve.org/CVERecord?id=${record.id}`,
        cves: [record.id],
        ...describeVersions(hits.flatMap((h) => h.versions)),
        date,
        reported: record.reservedAt,
        published: record.publishedAt,
      },
    ];
  });
}

// One alert per popular package an advisory names. The download check runs once per advisory.
export async function alertsFromPackageAdvisory(
  feeds: VulnerabilityFeeds,
  ecosystem: PackageEcosystem,
  a: PackageAdvisory,
): Promise<VulnerabilityAlert[]> {
  const alerts: VulnerabilityAlert[] = [];
  for (const name of new Set(a.packages.map((p) => p.name))) {
    if ((await feeds.packageDownloads(ecosystem, name)) < MIN_DOWNLOADS)
      continue;
    const own = a.packages.filter((p) => p.name === name);
    alerts.push({
      watch: name,
      ecosystem,
      kind: a.malware ? "malware" : "advisory",
      id: a.cveId ?? a.ghsaId,
      title: a.summary,
      detail: a.malware
        ? "Do not install. Check lockfiles for the affected versions."
        : undefined,
      severity: "critical",
      url: a.url,
      cves: a.cveId ? [a.cveId] : [],
      versions:
        own.flatMap((p) => (p.range ? [p.range] : [])).join(", ") || undefined,
      fix:
        own.flatMap((p) => (p.patched ? [p.patched] : [])).join(", ") ||
        undefined,
      date: a.publishedAt,
      published: a.publishedAt,
    });
  }
  return alerts;
}

// CVE.org runs first, so an advisory for a CVE it just sent is skipped by the scan's dedupe.
export function feedSources(
  feeds: VulnerabilityFeeds,
  githubToken: string,
): FeedSource[] {
  return [
    {
      name: "cve",
      entries: async () =>
        (await feeds.listRecentCves()).map((cve) => ({
          id: cve.id,
          date: cve.updatedAt,
          alerts: async () =>
            alertsFromCve(await feeds.fetchCve(cve.link), cve.updatedAt),
        })),
    },
    {
      name: "github",
      entries: async () => {
        const entries: FeedEntry[] = [];
        for (const p of WATCHED_PRODUCTS) {
          if (!p.github) continue;
          for (const a of await feeds.listRepoAdvisories(p.github, githubToken))
            entries.push({
              id: a.ghsaId,
              date: a.publishedAt,
              alerts: () => [
                {
                  watch: p.name,
                  kind: "advisory",
                  id: a.cveId ?? a.ghsaId,
                  title: a.summary,
                  severity: toSeverity(a.severity),
                  url: a.url,
                  cves: a.cveId ? [a.cveId] : [],
                  versions: a.ranges.join(", ") || undefined,
                  fix: a.patched.join(", ") || undefined,
                  date: a.publishedAt,
                  published: a.publishedAt,
                },
              ],
            });
        }
        return entries;
      },
    },
    {
      // A hijacked release gets a malware report hours before any CVE.
      name: "packages",
      entries: async () => {
        const entries: FeedEntry[] = [];
        for (const ecosystem of PACKAGE_ECOSYSTEMS)
          for (const type of ["reviewed", "malware"] as const)
            for (const a of await feeds.listCriticalAdvisories(
              ecosystem,
              type,
              githubToken,
            ))
              entries.push({
                id: a.ghsaId,
                date: a.publishedAt,
                alerts: () => alertsFromPackageAdvisory(feeds, ecosystem, a),
              });
        return entries;
      },
    },
    {
      // The patched package is in the archive, so `apt upgrade` fixes it.
      name: "ubuntu",
      entries: async () =>
        (await feeds.listUbuntuNotices(WATCHED_UBUNTU.release)).map((n) => ({
          id: n.id,
          date: n.publishedAt,
          alerts: () => {
            const hits = n.packages.filter((p) =>
              WATCHED_UBUNTU.packages.test(p.name),
            );
            if (!hits.length) return [];
            return [
              {
                watch: WATCHED_UBUNTU.name,
                kind: "fix",
                id: n.id,
                title: n.title,
                severity: "unknown",
                url: `https://ubuntu.com/security/notices/${n.id}`,
                cves: n.cves,
                fix: hits.map((p) => `${p.name} ${p.version}`).join(", "),
                date: n.publishedAt,
                published: n.publishedAt,
              },
            ];
          },
        })),
    },
    {
      name: "arch",
      entries: async () =>
        (await feeds.listArchAdvisories()).map((a) => ({
          id: a.id,
          date: a.date,
          alerts: async () => {
            if (!WATCHED_ARCH.packages.test(a.package)) return [];
            const group = await feeds.getArchGroup(a.group);
            return [
              {
                watch: WATCHED_ARCH.name,
                kind: "fix",
                id: a.id,
                title: `${a.package}: ${a.type}`,
                severity: toSeverity(a.severity),
                url: `https://security.archlinux.org/${a.id}`,
                cves: group.cves,
                fix: group.fixed ? `${a.package} ${group.fixed}` : undefined,
                date: a.date,
                published: a.date,
              },
            ];
          },
        })),
    },
    {
      // An entry here outranks any score, so it always counts as critical.
      name: "kev",
      entries: async () =>
        (await feeds.listExploitedCves()).map((k) => ({
          id: k.cveId,
          date: k.addedAt,
          // CISA's entry names no version. The CVE record has the fix, so an exploited CVE whose record is
          // older than the window still folds into its product's newest patch instead of standing alone.
          alerts: async () => {
            const watched = WATCHED_PRODUCTS.filter((p) =>
              k.labels.some((l) => p.product.test(l)),
            );
            if (!watched.length) return [];
            const record = await feeds.fetchCve(cveRecordUrl(k.cveId));
            return watched.map((p) => {
              const hits = record.affected.filter((a) =>
                a.labels.some((l) => p.product.test(l)),
              );
              return {
                watch: p.name,
                kind: "exploited" as const,
                id: k.cveId,
                title: record.title
                  ? shorten(record.title.trim(), 120)
                  : k.name,
                detail: k.ransomware
                  ? "Used in ransomware campaigns."
                  : undefined,
                severity: "critical" as const,
                url: `https://www.cve.org/CVERecord?id=${k.cveId}`,
                cves: [k.cveId],
                ...describeVersions(hits.flatMap((h) => h.versions)),
                date: k.addedAt,
                reported: record.reservedAt,
                published: record.publishedAt,
              };
            });
          },
        })),
    },
  ];
}
