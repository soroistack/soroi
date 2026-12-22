import type { VulnerabilityAlert } from "~/features/vulnerabilities/vulnerabilities";
import type { CveRecord } from "~/providers/vulnerability-feeds/cve-org";
import type { VulnerabilityFeeds } from "~/providers/vulnerability-feeds/feeds";
import { describe, expect, it } from "vitest";
import {
  alertsFromCve,
  alertsFromPackageAdvisory,
  feedSources,
  firstSentence,
} from "~/features/vulnerabilities/server/feed-sources";
import { dedupe } from "~/features/vulnerabilities/server/service";

function record(labels: string[], over: Partial<CveRecord> = {}): CveRecord {
  return {
    id: "CVE-2026-1",
    published: true,
    reservedAt: "2026-07-10T00:00:00Z",
    publishedAt: "2026-10-21T00:00:00Z",
    title: "A bug",
    description: "Something breaks.",
    affected: [
      {
        labels,
        versions: [
          { version: "8.5.0", status: "affected", lessThan: "8.5.13" },
        ],
      },
    ],
    baseSeverity: "CRITICAL",
    ...over,
  };
}

describe("alertsFromCve", () => {
  it("matches the vendor and product name, and keeps the dates", () => {
    const [a] = alertsFromCve(
      record(["php group php"]),
      "2026-10-21T00:00:00Z",
    );
    expect(a?.watch).toBe("PHP");
    expect(a?.severity).toBe("critical");
    expect(a?.fix).toBe("8.5.13");
    expect(a?.reported).toBe("2026-07-10T00:00:00Z");
  });

  it("ignores a product that only mentions a watched name in its description", () => {
    const alerts = alertsFromCve(
      record(["acme wp-gallery"], {
        description: "PHP object injection in a WordPress plugin.",
      }),
      "2026-10-21T00:00:00Z",
    );
    expect(alerts).toEqual([]);
  });

  it("keeps NGINX Plus out and NGINX Open Source in", () => {
    expect(alertsFromCve(record(["f5 nginx plus"]), "x")).toEqual([]);
    expect(alertsFromCve(record(["f5 nginx open source"]), "x")[0]?.watch).toBe(
      "nginx",
    );
  });

  it("keeps the fix of every range GitHub lists, past the four the text shows", () => {
    const ranges = [
      ">= 4.0.0, < 6.4.6",
      ">= 7.0.0, < 7.3.8",
      ">= 8.0.0, < 8.1.7",
      ">= 8.2.0, < 8.2.5",
      ">= 8.3.0, < 8.3.7",
    ];
    const [a] = alertsFromCve(
      record(["vitejs vite"], {
        affected: [
          {
            labels: ["vitejs vite"],
            versions: ranges.map((version) => ({
              version,
              status: "affected",
            })),
          },
        ],
      }),
      "2026-11-30T22:25:25Z",
    );
    expect(a?.fix).toBe("6.4.6, 7.3.8, 8.1.7, 8.2.5, 8.3.7");
    expect(a?.versions).toMatch(/< 8\.2\.5, \.\.\.$/);
  });

  it("skips records that are not published", () => {
    expect(
      alertsFromCve(record(["php group php"], { published: false }), "x"),
    ).toEqual([]);
  });
});

describe("alertsFromPackageAdvisory", () => {
  const feeds = {
    packageDownloads: (_: string, name: string) =>
      Promise.resolve(name === "vite" ? 320_000_000 : 29_000),
  } as unknown as VulnerabilityFeeds;

  it("keeps popular packages and drops small ones, so no package list is needed", async () => {
    const alerts = await alertsFromPackageAdvisory(feeds, "npm", {
      ghsaId: "GHSA-p4f5-76q4-ffq7",
      cveId: "CVE-2026-140097",
      malware: false,
      summary: "Vite: dev server permits remote code execution",
      url: "https://github.com/advisories/GHSA-p4f5-76q4-ffq7",
      publishedAt: "2026-12-16T17:26:37Z",
      packages: [
        { name: "vite", range: ">= 8.3.0, < 8.3.7", patched: "8.3.7" },
        { name: "vite", range: ">= 7.0.0, < 7.3.8", patched: "7.3.8" },
        { name: "vite-plus", range: "< 1.5.1", patched: "1.5.1" },
      ],
    });
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      watch: "vite",
      ecosystem: "npm",
      kind: "advisory",
      id: "CVE-2026-140097",
      severity: "critical",
      fix: "8.3.7, 7.3.8",
    });
  });
});

describe("firstSentence", () => {
  it("does not end a sentence at an ellipsis inside it", () => {
    expect(
      firstSentence(
        "Type confusion after ALTER ... TYPE runs code. More text.",
      ),
    ).toBe("Type confusion after ALTER ... TYPE runs code.");
  });
});

describe("dedupe", () => {
  const cve = (over: Partial<VulnerabilityAlert>): VulnerabilityAlert => ({
    watch: "Bun",
    kind: "cve",
    id: "CVE-7",
    title: "t",
    severity: "high",
    url: "u",
    cves: ["CVE-7"],
    date: "2026-11-01T00:00:00Z",
    ...over,
  });

  it("counts a CVE once when CVE.org and a GitHub advisory both list it", () => {
    const kept = dedupe(
      [cve({}), cve({ kind: "advisory", id: "GHSA-x" })],
      new Set(),
    );
    expect(kept.map((a) => a.id)).toEqual(["CVE-7"]);
  });

  it("marks the CVE exploited instead of keeping a separate exploited report from the same scan", () => {
    const kept = dedupe([cve({}), cve({ kind: "exploited" })], new Set());
    expect(kept).toHaveLength(1);
    expect(kept[0]?.exploited).toBe(true);
  });

  it("drops a CVE that an earlier scan stored", () => {
    expect(dedupe([cve({})], new Set(["CVE-7"]))).toEqual([]);
  });
});

describe("the exploited feed", () => {
  it("reads the CVE record, so an exploited CVE carries its fix and folds into its product's patch", async () => {
    const feeds = {
      listExploitedCves: () =>
        Promise.resolve([
          {
            cveId: "CVE-2026-109618",
            labels: ["php php"],
            name: "PHP Memory Corruption Vulnerability",
            addedAt: "2026-11-01",
            ransomware: false,
          },
        ]),
      fetchCve: () =>
        Promise.resolve(
          record(["php group php"], {
            id: "CVE-2026-109618",
            title: "RCE via OOM corruption",
          }),
        ),
    } as unknown as VulnerabilityFeeds;
    const kev = feedSources(feeds, "").find((s) => s.name === "kev");
    const [entry] = (await kev?.entries()) ?? [];
    const [alert] = (await entry?.alerts()) ?? [];
    expect(alert).toMatchObject({
      watch: "PHP",
      kind: "exploited",
      title: "RCE via OOM corruption",
      fix: "8.5.13",
      reported: "2026-07-10T00:00:00Z",
    });
  });
});
