import type {
  Severity,
  VulnerabilityAlert,
} from "~/features/vulnerabilities/vulnerabilities";
import { severityRank } from "~/features/vulnerabilities/vulnerabilities";

// One patch: every CVE of one product that one release fixes. Ubuntu and Arch notices with the same CVEs ride along.
export interface Patch {
  key: string;
  watch: string;
  // The worst alert. Its title and ID stand for the patch.
  lead: VulnerabilityAlert;
  alerts: VulnerabilityAlert[];
  distro: VulnerabilityAlert[];
  severity: Severity;
  exploited: boolean;
  malware: boolean;
  fix?: string;
  cves: string[];
  date: string;
  addedAt: string;
  reported?: string;
  published?: string;
  // Older patches of the same product that this one replaces: upgrading to it fixes theirs too.
  older: number;
  // Affected versions of the newest patch. The lead can come from an older one, so its range can be too narrow.
  affected?: string;
}

// An alert with the time this watcher first recorded it.
export type StoredAlert = VulnerabilityAlert & { addedAt: string };

const isVersion = (v: string) => /^v?\d+(\.\d+)*/.test(v);
const plain = (v: string) =>
  v.replace(/^v/, "").replace(/[^\d.].*$/, "") || "0";

// Semver order on the numeric part. Bun.semver is not in Node, and versions like 10.6p2 are not semver.
export function compareVersions(a: string, b: string) {
  const pa = plain(a).split(".").map(Number);
  const pb = plain(b).split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

// GitHub-sourced CVE records write ranges like "< 12.68.0, >= 13.0.0, < 13.29.0". The "<" bounds are the fixes.
function fixesOf(a: VulnerabilityAlert) {
  const listed = (a.fix ?? "").split(/,\s*/).filter(isVersion);
  if (listed.length) return listed;
  return [...(a.versions ?? "").matchAll(/<\s*(v?\d[\w.]*)/g)].flatMap((m) =>
    m[1] ? [m[1]] : [],
  );
}

// "8.2.36, 8.3.37, 8.5.13" -> "8.5.13". CVEs of one release list different subsets of lines, but share the newest.
function newest(versions: string[]) {
  return versions
    .filter(isVersion)
    .reduce<string | undefined>(
      (a, b) => (a === undefined || compareVersions(b, a) > 0 ? b : a),
      undefined,
    );
}

function fixList(versions: string[]) {
  const all = [...new Set(versions.filter(isVersion))].sort(compareVersions);
  return all.length ? all.join(", ") : undefined;
}

function score(a: VulnerabilityAlert) {
  if (a.kind === "malware") return 9;
  if (a.kind === "exploited" || a.exploited) return 8;
  return severityRank(a.severity);
}

function worst(alerts: VulnerabilityAlert[]) {
  const first = alerts[0];
  if (!first) throw new Error("A patch needs at least one alert");
  return alerts.reduce((w, a) => (score(a) > score(w) ? a : w), first);
}

const latest = (dates: (string | undefined)[]) =>
  dates
    .filter((d): d is string => !!d)
    .sort()
    .at(-1) ?? new Date(0).toISOString();
const earliest = (dates: (string | undefined)[]) =>
  dates.filter((d): d is string => !!d).sort()[0];

function patchOf(
  key: string,
  list: VulnerabilityAlert[],
  addedAt: string[],
): Patch {
  const lead = worst(list);
  return {
    key,
    watch: lead.watch,
    lead,
    alerts: [...list].sort((a, b) => score(b) - score(a)),
    distro: [],
    severity: list.reduce<Severity>(
      (s, a) => (severityRank(a.severity) > severityRank(s) ? a.severity : s),
      "unknown",
    ),
    exploited: list.some((a) => a.kind === "exploited" || a.exploited),
    malware: list.some((a) => a.kind === "malware"),
    fix: fixList(list.flatMap(fixesOf)),
    cves: [...new Set(list.flatMap((a) => a.cves))],
    date: latest(list.map((a) => a.date)),
    addedAt: latest(addedAt),
    reported: earliest(list.map((a) => a.reported)),
    published: earliest(list.map((a) => a.published ?? a.date)),
    older: 0,
    affected: lead.versions,
  };
}

const major = (v: string) => plain(v).split(".")[0];

// One patch per product line: the newest release fixes everything older, so older patches fold into it.
// Only patches on the same major version merge: Docker Desktop 4.x and Docker Engine 29.x stay apart.
// A patch with no fixed version yet stays on its own, because no upgrade fixes it.
function latestOnly(patches: Patch[]) {
  const alone: Patch[] = [];
  const lines = new Map<string, Patch>();
  for (const p of patches) {
    const top = newest((p.fix ?? "").split(", "));
    if (!top || p.lead.kind === "fix") {
      alone.push(p);
      continue;
    }
    const line = `${p.watch}|${major(top)}`;
    const current = lines.get(line);
    if (!current) {
      lines.set(line, p);
      continue;
    }
    const currentTop = newest((current.fix ?? "").split(", ")) ?? "0";
    const [keep, old] =
      compareVersions(currentTop, top) >= 0 ? [current, p] : [p, current];
    const alerts = [...keep.alerts, ...old.alerts].sort(
      (a, b) => score(b) - score(a),
    );
    lines.set(line, {
      ...keep,
      lead: worst(alerts),
      alerts,
      distro: [...keep.distro, ...old.distro],
      severity:
        severityRank(old.severity) > severityRank(keep.severity)
          ? old.severity
          : keep.severity,
      exploited: keep.exploited || old.exploited,
      malware: keep.malware || old.malware,
      cves: [...new Set([...keep.cves, ...old.cves])],
      date: latest([keep.date, old.date]),
      addedAt: latest([keep.addedAt, old.addedAt]),
      reported: earliest([keep.reported, old.reported]),
      published: earliest([keep.published, old.published]),
      older: keep.older + old.older + 1,
      affected: keep.affected,
    });
  }
  return [...alone, ...lines.values()];
}

export function groupAlerts(stored: StoredAlert[]): Patch[] {
  const buckets = new Map<string, StoredAlert[]>();
  for (const a of stored) {
    if (a.kind !== "cve" && a.kind !== "advisory" && a.kind !== "malware")
      continue;
    const key = `${a.watch}|${a.kind === "malware" ? a.id : (newest(fixesOf(a)) ?? a.date.slice(0, 10))}`;
    buckets.set(key, [...(buckets.get(key) ?? []), a]);
  }
  // An exploited report joins the group of its CVE. Without one, it is a group of its own.
  for (const a of stored) {
    if (a.kind !== "exploited") continue;
    const hit = [...buckets.values()].find((list) =>
      list.some(
        (x) => x.watch === a.watch && x.cves.some((c) => a.cves.includes(c)),
      ),
    );
    if (hit) {
      for (const x of hit)
        if (x.cves.some((c) => a.cves.includes(c))) x.exploited = true;
    } else buckets.set(`${a.watch}|kev|${a.id}`, [a]);
  }

  const patches = [...buckets].map(([key, list]) =>
    patchOf(
      key,
      list,
      list.map((a) => a.addedAt),
    ),
  );

  // A distro notice that ships any of a patch's CVEs is that patch's distro fix.
  for (const d of stored) {
    if (d.kind !== "fix") continue;
    const hit = patches.filter((p) => p.cves.some((c) => d.cves.includes(c)));
    for (const p of hit) p.distro.push(d);
    // An Arch advisory rated critical stands alone when no CVE patch has it. Ubuntu notices carry no rating.
    if (!hit.length && d.severity === "critical")
      patches.push(patchOf(`${d.watch}|${d.id}`, [d], [d.addedAt]));
  }
  return latestOnly(patches);
}

// Only these reach the page and Telegram: exploited, malware, or a critical CVE in the patch.
export function isCritical(p: Patch) {
  return p.exploited || p.malware || p.severity === "critical";
}
