import type { MetricSample } from "~/features/apps/server-advice";
import { describe, expect, it } from "vitest";
import { adviseServer } from "~/features/apps/server-advice";

const now = new Date("2026-10-30T12:00:00Z");
const GB = 1024 ** 3;

// One sample every 5 minutes over the last `hours` hours.
function samples(
  hours: number,
  value: { cpu: number; memoryPercent: number; apps?: MetricSample["apps"] },
): MetricSample[] {
  return Array.from({ length: hours * 12 }, (_, index) => ({
    at: new Date(now.getTime() - index * 5 * 60 * 1000),
    cpuPercent: value.cpu,
    memoryUsedBytes: (value.memoryPercent / 100) * 4 * GB,
    memoryTotalBytes: 4 * GB,
    apps: value.apps ?? [],
  }));
}

const current = { name: "cx23", cores: 2, memoryGb: 4, monthlyCents: 499 };
const candidates = [
  { name: "cx33", cores: 4, memoryGb: 8, monthlyCents: 839 },
  { name: "cx43", cores: 8, memoryGb: 16, monthlyCents: 1599 },
  { name: "cx53", cores: 16, memoryGb: 32, monthlyCents: null },
];
const apps = [
  { slug: "shop", name: "shop" },
  { slug: "blog", name: "blog" },
];

describe("per-server advice", () => {
  it("waits for an hour of data", () => {
    const result = adviseServer({
      samples: samples(0.5, { cpu: 99, memoryPercent: 99 }),
      now,
      current,
      candidates,
      apps,
    });
    expect(result.advice).toEqual([
      expect.objectContaining({ kind: "collecting" }),
    ]);
  });

  it("suggests the cheapest larger type and moving the busiest app when CPU averages 80% or more", () => {
    const result = adviseServer({
      samples: samples(24, {
        cpu: 85,
        memoryPercent: 50,
        apps: [
          { appSlug: "shop", cpuPercent: 120, memoryBytes: GB },
          { appSlug: "blog", cpuPercent: 30, memoryBytes: 0.5 * GB },
        ],
      }),
      now,
      current,
      candidates,
      apps,
    });
    expect(result.cpuAvgPercent).toBe(85);
    expect(result.memoryAvgPercent).toBe(50);
    expect(result.advice).toEqual([
      {
        kind: "cpu",
        message:
          "CPU averaged 85% over 24 h: upgrade to CX33 (+€3.40/mo) or move shop to a new server.",
        upgrade: { serverType: "cx33", deltaMonthlyCents: 340 },
        moveApp: "shop",
      },
    ]);
    expect(result.apps[0]).toMatchObject({
      slug: "shop",
      cpuAvgPercent: 120,
      memoryAvgBytes: GB,
    });
  });

  it("averages only the last 24 hours", () => {
    const old = samples(24, { cpu: 100, memoryPercent: 100 }).map((sample) => ({
      ...sample,
      at: new Date(sample.at.getTime() - 25 * 60 * 60 * 1000),
    }));
    const result = adviseServer({
      samples: [...old, ...samples(24, { cpu: 50, memoryPercent: 50 })],
      now,
      current,
      candidates,
      apps,
    });
    expect(result.cpuAvgPercent).toBe(50);
    expect(result.samples).toBe(24 * 12);
    expect(result.advice).toEqual([]);
  });

  it("advises on memory separately and without a move for a single app", () => {
    const result = adviseServer({
      samples: samples(24, { cpu: 10, memoryPercent: 90 }),
      now,
      current,
      candidates,
      apps: [apps[0] ?? { slug: "shop", name: "shop" }],
    });
    expect(result.advice).toEqual([
      expect.objectContaining({
        kind: "memory",
        message:
          "Memory use averaged 90% over 24 h: upgrade to CX33 (+€3.40/mo).",
        moveApp: null,
      }),
    ]);
  });

  it("tells the user there is room when the server is mostly idle", () => {
    const result = adviseServer({
      samples: samples(24, { cpu: 5, memoryPercent: 20 }),
      now,
      current,
      candidates,
      apps,
    });
    expect(result.advice).toEqual([expect.objectContaining({ kind: "room" })]);
  });

  it("does not offer room for more apps when the disk is nearly full", () => {
    const idle = {
      samples: samples(24, { cpu: 5, memoryPercent: 20 }),
      now,
      current,
      candidates,
      apps,
    };
    expect(adviseServer({ ...idle, diskPercent: 85 }).advice).toEqual([]);
    expect(adviseServer({ ...idle, diskPercent: 84 }).advice).toEqual([
      expect.objectContaining({ kind: "room" }),
    ]);
  });

  it("says when there is no larger type", () => {
    const result = adviseServer({
      samples: samples(24, { cpu: 95, memoryPercent: 10 }),
      now,
      current,
      candidates: [],
      apps: [],
    });
    expect(result.advice[0]?.message).toBe(
      "CPU averaged 95% over 24 h. This server has no larger type to move to: move an app to a new server.",
    );
  });
});
