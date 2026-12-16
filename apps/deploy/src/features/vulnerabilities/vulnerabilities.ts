import type { PackageEcosystem } from "~/providers/vulnerability-feeds/advisory-feeds";

export const SEVERITIES = [
  "unknown",
  "low",
  "medium",
  "high",
  "critical",
] as const;
export type Severity = (typeof SEVERITIES)[number];

export function severityRank(s: string) {
  return Math.max(0, SEVERITIES.indexOf(s as Severity));
}

export function toSeverity(raw: string | undefined): Severity {
  const s = raw?.toLowerCase();
  if (s === "moderate") return "medium";
  if (s === "important") return "high";
  return SEVERITIES.includes(s as Severity) ? (s as Severity) : "unknown";
}

// One vulnerability report for one watched product, as a feed published it.
export interface VulnerabilityAlert {
  // The watched product, e.g. "nginx", or the package name. Patches group by it.
  watch: string;
  // cve: CVE.org. advisory: a GitHub or OSV advisory. fix: a distro notice that ships a patched package.
  // exploited: CISA lists it as used by attackers. malware: a hijacked package release.
  kind: "cve" | "advisory" | "fix" | "exploited" | "malware";
  id: string;
  title: string;
  detail?: string;
  severity: Severity;
  url: string;
  cves: string[];
  // Affected versions, e.g. "1.25.0 to <1.29.3".
  versions?: string;
  fix?: string;
  // Set when the alert is about a library of a package registry.
  ecosystem?: PackageEcosystem;
  // Set on a CVE alert when CISA lists the same CVE as exploited in the same scan.
  exploited?: boolean;
  // When the feed published the item.
  date: string;
  // When the CVE ID was reserved: about when the bug was reported to the vendor.
  reported?: string;
  // When the CVE or advisory was made public.
  published?: string;
}

export type PatchTone = "malware" | "exploited" | "critical";

export interface FixStepCommand {
  cmd: string;
}
export type FixStep = string | FixStepCommand;
export interface FixTab {
  tab: "SSH" | "Code";
  steps: FixStep[];
}

// One card on the vulnerabilities page: every CVE of one product that one upgrade fixes.
export interface PatchView {
  id: string;
  watch: string;
  tone: PatchTone;
  title: string;
  detail?: string;
  isNew: boolean;
  cveCount: number;
  replacesOlder: number;
  affected?: string;
  fix?: string;
  reportedAt?: string;
  publishedAt?: string;
  fixReleasedAt?: string;
  distro: {
    name: string;
    id: string;
    url: string;
    fix?: string;
    date: string;
  }[];
  cves: { id: string; title: string; url: string; tone: string }[];
  tabs: FixTab[];
  aiPrompt: string;
}

// "17 Nov 2026". UTC, so the server render and hydration print the same date.
export function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function toneLabel(tone: PatchTone) {
  if (tone === "malware") return "Malicious release";
  if (tone === "exploited") return "Exploited in the wild";
  return "Critical";
}

// The critical patches of the last week, for Home.
export interface RecentVulnerabilities {
  patches: Pick<
    PatchView,
    "id" | "watch" | "tone" | "title" | "fix" | "publishedAt"
  >[];
  // How many more are on the vulnerabilities page.
  more: number;
}

export interface VulnerabilityPage {
  patches: PatchView[];
  newCount: number;
  // The visitor's previous visit, when there was one. Patches that arrived after it are new.
  previousVisitAt: string | null;
  checkedAt: string | null;
}
