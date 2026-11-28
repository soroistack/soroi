import type { Patch } from "~/features/vulnerabilities/server/patches";
import type {
  PatchTone,
  PatchView,
  VulnerabilityAlert,
} from "~/features/vulnerabilities/vulnerabilities";
import { aiPromptFor } from "~/features/vulnerabilities/server/ai-prompt";
import { fixTabsFor } from "~/features/vulnerabilities/server/fix-playbooks";

export function patchTone(p: Patch): PatchTone {
  if (p.malware) return "malware";
  if (p.exploited) return "exploited";
  return "critical";
}

function alertTone(a: VulnerabilityAlert) {
  if (a.kind === "malware") return "malware";
  if (a.kind === "exploited" || a.exploited) return "exploited";
  return a.severity;
}

// The first release that fixed it: the earliest release date among the fixed versions.
export function fixReleasedAt(p: Patch, releases: Map<string, string | null>) {
  return (p.fix ?? "")
    .split(", ")
    .map((v) => releases.get(`${p.watch}@${v}`))
    .filter((d): d is string => !!d)
    .sort()[0];
}

// Some CVE descriptions only repeat the title.
function overview(a: VulnerabilityAlert) {
  const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  return a.detail && !flat(a.detail).startsWith(flat(a.title))
    ? a.detail
    : undefined;
}

export function toPatchView(
  p: Patch,
  releases: Map<string, string | null>,
  isNew: boolean,
): PatchView {
  const tabs = fixTabsFor(p);
  return {
    id: p.lead.id,
    watch: p.watch,
    tone: patchTone(p),
    title: p.lead.title,
    detail: overview(p.lead),
    isNew,
    cveCount: p.alerts.length,
    replacesOlder: p.older,
    affected: p.affected,
    fix: p.fix,
    reportedAt: p.reported,
    publishedAt: p.published,
    fixReleasedAt: fixReleasedAt(p, releases),
    distro: p.distro.map((d) => ({
      name: d.watch,
      id: d.id,
      url: d.url,
      fix: d.fix,
      date: d.date,
    })),
    cves: p.alerts.map((a) => ({
      id: a.id,
      title: a.title,
      url: a.url,
      tone: alertTone(a),
    })),
    tabs,
    aiPrompt: aiPromptFor(p, tabs),
  };
}
