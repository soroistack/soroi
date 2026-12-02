import type { VulnerabilityAlert } from "~/features/vulnerabilities/vulnerabilities";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-12-01T10:00:00Z");
const DAY_MS = 24 * 60 * 60_000;

function alert(
  id: string,
  daysAgo: number,
  over: Partial<VulnerabilityAlert> = {},
): VulnerabilityAlert {
  const date = new Date(NOW.getTime() - daysAgo * DAY_MS).toISOString();
  return {
    watch: `Product ${id}`,
    kind: "cve",
    id,
    title: `Bug ${id}`,
    severity: "critical",
    url: `https://www.cve.org/CVERecord?id=${id}`,
    cves: [id],
    fix: "1.2.3",
    date,
    published: date,
    ...over,
  };
}

describe.skipIf(!databaseUrl)("recent vulnerabilities (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);
  let m: Awaited<ReturnType<typeof load>> | null = null;

  async function load() {
    const service = await import("~/features/vulnerabilities/server/service");
    const schema = await import("~/features/vulnerabilities/server/schema");
    return { ...service, ...schema };
  }
  function mod() {
    if (!m) throw new Error("Not loaded");
    return m;
  }

  beforeAll(async () => {
    m = await load();
  });
  beforeEach(async () => {
    await t.get().db.delete(mod().VulnerabilityAlertRow);
  });

  async function store(alerts: VulnerabilityAlert[]) {
    await t
      .get()
      .db.insert(mod().VulnerabilityAlertRow)
      .values(
        alerts.map((a) => ({
          key: `${a.watch}|${a.kind}|${a.id}`,
          alert: a,
          publishedAt: new Date(a.date),
          addedAt: NOW,
        })),
      );
  }

  it("shows the week's critical patches, exploited first, and counts the rest", async () => {
    await store([
      alert("CVE-1", 1),
      alert("CVE-2", 2),
      alert("CVE-3", 3),
      alert("CVE-4", 6, { exploited: true }),
      alert("CVE-OLD", 8),
      alert("CVE-HIGH", 1, { severity: "high" }),
    ]);
    const recent = await mod().getRecentVulnerabilities(t.get().db, NOW);
    expect(recent.patches.map((p) => p.id)).toEqual([
      "CVE-4",
      "CVE-1",
      "CVE-2",
    ]);
    expect(recent.patches[0]?.tone).toBe("exploited");
    expect(recent.patches[0]?.fix).toBe("1.2.3");
    expect(recent.more).toBe(1);
  });

  it("records no visit", async () => {
    await store([alert("CVE-1", 1)]);
    const before = await t.get().db.select().from(mod().VulnerabilityVisit);
    await mod().getRecentVulnerabilities(t.get().db, NOW);
    expect(await t.get().db.select().from(mod().VulnerabilityVisit)).toEqual(
      before,
    );
  });
});
