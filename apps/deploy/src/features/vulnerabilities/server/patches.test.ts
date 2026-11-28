import type { StoredAlert } from "~/features/vulnerabilities/server/patches";
import { describe, expect, it } from "vitest";
import {
  compareVersions,
  groupAlerts,
  isCritical,
} from "~/features/vulnerabilities/server/patches";

const ADDED = "2026-11-19T10:00:00Z";

function alert(
  over: Partial<StoredAlert> & Pick<StoredAlert, "id">,
): StoredAlert {
  return {
    watch: "PHP",
    kind: "cve",
    title: `Bug ${over.id}`,
    severity: "high",
    url: `https://www.cve.org/CVERecord?id=${over.id}`,
    cves: [over.id],
    date: "2026-11-18T00:00:00Z",
    addedAt: ADDED,
    ...over,
  };
}

describe("groupAlerts", () => {
  it("puts the CVEs one release fixes into one patch", () => {
    const patches = groupAlerts([
      alert({ id: "CVE-1", fix: "8.4.28, 8.5.13", severity: "critical" }),
      alert({ id: "CVE-2", fix: "8.5.13" }),
    ]);
    expect(patches).toHaveLength(1);
    expect(patches[0]?.alerts.map((a) => a.id)).toEqual(["CVE-1", "CVE-2"]);
    expect(patches[0]?.fix).toBe("8.4.28, 8.5.13");
  });

  it("folds an older patch of the same line into the newest, and keeps its exploited flag", () => {
    const [patch, ...rest] = groupAlerts([
      alert({
        id: "CVE-OLD",
        fix: "8.5.12",
        severity: "critical",
        versions: "8.5.0 to <8.5.12",
      }),
      alert({
        id: "CVE-OLD",
        kind: "exploited",
        severity: "critical",
        fix: undefined,
      }),
      alert({
        id: "CVE-NEW",
        fix: "8.5.13",
        severity: "high",
        versions: "8.5.0 to <8.5.13",
      }),
    ]);
    expect(rest).toHaveLength(0);
    expect(patch?.fix).toBe("8.5.13");
    expect(patch?.older).toBe(1);
    expect(patch?.exploited).toBe(true);
    // The lead is the worst CVE, but "Affected" is the newest patch's range.
    expect(patch?.lead.id).toBe("CVE-OLD");
    expect(patch?.affected).toBe("8.5.0 to <8.5.13");
  });

  it("keeps different major versions apart, so Docker Desktop and Docker Engine do not merge", () => {
    const patches = groupAlerts([
      alert({ id: "CVE-D", watch: "Docker", fix: "4.97.0" }),
      alert({ id: "CVE-E", watch: "Docker", fix: "29.9.3" }),
    ]);
    expect(patches.map((p) => p.fix).sort()).toEqual(["29.9.3", "4.97.0"]);
  });

  it("reads the fix from GitHub-style ranges when the record gives no fixed version", () => {
    const [patch] = groupAlerts([
      alert({
        id: "CVE-L",
        watch: "Laravel",
        versions: "< 12.68.0, >= 13.0.0, < 13.29.0",
      }),
    ]);
    expect(patch?.fix).toBe("12.68.0, 13.29.0");
  });

  it("attaches a distro notice that ships the same CVEs", () => {
    const [patch] = groupAlerts([
      alert({ id: "CVE-9", watch: "nginx", fix: "1.31.9" }),
      alert({
        id: "USN-1",
        watch: "Ubuntu 24.04",
        kind: "fix",
        severity: "unknown",
        cves: ["CVE-9"],
        fix: "nginx 1.24.0-2ubuntu7.20",
      }),
    ]);
    expect(patch?.distro.map((d) => d.id)).toEqual(["USN-1"]);
  });

  it("counts a patch as critical when one CVE is critical or it is exploited", () => {
    const patches = groupAlerts([
      alert({ id: "CVE-A", watch: "Redis", fix: "8.2.2", severity: "high" }),
      alert({ id: "CVE-B", watch: "Vite", fix: "6.3.6", severity: "critical" }),
    ]);
    expect(patches.filter(isCritical).map((p) => p.watch)).toEqual(["Vite"]);
  });
});

describe("compareVersions", () => {
  it("orders numerically, not as text, and reads OpenSSH-style versions", () => {
    expect(compareVersions("8.5.13", "8.5.9")).toBeGreaterThan(0);
    expect(compareVersions("10.6p2", "9.9p1")).toBeGreaterThan(0);
    expect(compareVersions("v1.4.4", "1.4.4")).toBe(0);
  });
});
