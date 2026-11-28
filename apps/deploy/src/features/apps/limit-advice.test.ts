import type { MetricSample } from "~/features/apps/server-advice";
import { describe, expect, it } from "vitest";
import {
  adviseAppLimits,
  adviseServerLimits,
} from "~/features/apps/limit-advice";

const now = new Date("2026-11-25T12:00:00Z");
const MB = 1024 * 1024;
const HOUR = 60 * 60 * 1000;

// One sample every 5 minutes, from `fromHours` ago to `toHours` ago.
function samples(
  fromHours: number,
  toHours: number,
  value: {
    cpu?: number;
    memoryPercent?: number;
    app?: Partial<MetricSample["apps"][number]>;
  },
): MetricSample[] {
  const count = Math.round((fromHours - toHours) * 12);
  return Array.from({ length: count + 1 }, (_, index) => ({
    at: new Date(now.getTime() - toHours * HOUR - index * 5 * 60 * 1000),
    cpuPercent: value.cpu ?? 10,
    memoryUsedBytes: ((value.memoryPercent ?? 30) / 100) * 4096 * MB,
    memoryTotalBytes: 4096 * MB,
    apps: value.app
      ? [
          {
            appSlug: "shop",
            cpuPercent: 5,
            memoryBytes: 100 * MB,
            ...value.app,
          },
        ]
      : [],
  }));
}

const shop = {
  id: "app-1",
  slug: "shop",
  name: "shop",
  memoryMb: 512,
  cpus: 1,
};

describe("app limit advice", () => {
  it("waits for a full day of samples", () => {
    expect(
      adviseAppLimits({
        samples: samples(20, 0, { app: { memoryBytes: 500 * MB } }),
        now,
        apps: [shop],
      }),
    ).toEqual([]);
  });

  it("suggests more memory when the peak comes within 10% of the limit", () => {
    const [advice] = adviseAppLimits({
      samples: [
        ...samples(48, 0, { app: { memoryBytes: 300 * MB } }),
        ...samples(10, 9, { app: { memoryBytes: 480 * MB } }),
      ],
      now,
      apps: [shop],
    });
    expect(advice?.memory).toEqual({
      direction: "raise",
      current: 512,
      suggested: 768,
      peakBytes: 480 * MB,
    });
    expect(advice?.short).toBe("Memory near its limit: raise to 768 MB");
  });

  it("suggests less memory when half the limit still leaves room for the peak", () => {
    const [advice] = adviseAppLimits({
      samples: samples(72, 0, { app: { memoryBytes: 60 * MB } }),
      now,
      apps: [shop],
    });
    expect(advice?.memory).toMatchObject({
      direction: "lower",
      suggested: 256,
    });
    expect(advice?.message).toBe(
      "shop: memory peaked at 60 MB of its 512 MB limit: 256 MB is enough (last 7 days).",
    );
  });

  it("says nothing when the memory limit fits", () => {
    expect(
      adviseAppLimits({
        samples: samples(72, 0, { app: { memoryBytes: 300 * MB } }),
        now,
        apps: [shop],
      }),
    ).toEqual([]);
  });

  it("ignores samples taken under an older memory limit", () => {
    const result = adviseAppLimits({
      samples: [
        ...samples(72, 30, {
          app: { memoryBytes: 250 * MB, memoryLimitBytes: 256 * MB },
        }),
        ...samples(28, 0, {
          app: { memoryBytes: 300 * MB, memoryLimitBytes: 512 * MB },
        }),
      ],
      now,
      apps: [shop],
    });
    expect(result).toEqual([]);
  });

  it("suggests more CPU when the app works near its limit most of the time", () => {
    const [advice] = adviseAppLimits({
      samples: samples(48, 0, {
        app: { cpuPercent: 95, memoryBytes: 300 * MB },
      }),
      now,
      apps: [shop],
    });
    expect(advice?.cpu).toMatchObject({
      direction: "raise",
      current: 1,
      suggested: 2,
    });
    expect(advice?.memory).toBeNull();
  });

  it("suggests less CPU only when the limit is four times the need", () => {
    const [advice] = adviseAppLimits({
      samples: samples(48, 0, {
        app: { cpuPercent: 5, memoryBytes: 300 * MB },
      }),
      now,
      apps: [{ ...shop, cpus: 2 }],
    });
    expect(advice?.cpu).toMatchObject({ direction: "lower", suggested: 0.25 });
    expect(
      adviseAppLimits({
        samples: samples(48, 0, {
          app: { cpuPercent: 30, memoryBytes: 300 * MB },
        }),
        now,
        apps: [{ ...shop, cpus: 1 }],
      }),
    ).toEqual([]);
  });

  it("joins memory and CPU into one note", () => {
    const [advice] = adviseAppLimits({
      samples: samples(48, 0, {
        app: { cpuPercent: 99, memoryBytes: 500 * MB },
      }),
      now,
      apps: [shop],
    });
    expect(advice?.short).toBe(
      "Memory near its limit: raise to 768 MB · CPU near its limit: raise to 2 cores",
    );
  });
});

describe("server limit advice", () => {
  const server = { serverId: "srv-1", serverName: "apps-1", now };

  it("flags CPU and memory that average near the limit over 24 h", () => {
    expect(
      adviseServerLimits({
        ...server,
        samples: samples(24, 0, { cpu: 85, memoryPercent: 90 }),
      }),
    ).toEqual([
      {
        serverId: "srv-1",
        kind: "cpu",
        message:
          "apps-1: CPU averaged 85% over 24 h. It may need a larger server.",
      },
      {
        serverId: "srv-1",
        kind: "memory",
        message:
          "apps-1: memory use averaged 90% over 24 h. It may need a larger server.",
      },
    ]);
  });

  it("stays quiet for a server with room, and without an hour of data", () => {
    expect(
      adviseServerLimits({
        ...server,
        samples: samples(24, 0, { cpu: 40, memoryPercent: 60 }),
      }),
    ).toEqual([]);
    expect(
      adviseServerLimits({
        ...server,
        samples: samples(0.5, 0, { cpu: 99, memoryPercent: 99 }),
      }),
    ).toEqual([]);
  });
});
