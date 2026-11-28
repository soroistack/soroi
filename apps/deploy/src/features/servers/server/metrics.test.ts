import { describe, expect, it } from "vitest";
import {
  createTtlCache,
  summarizeMetrics,
  toLivePoints,
  toMetricSeries,
  watchLiveMetrics,
} from "~/features/servers/server/metrics";
import { createManualClock } from "~/providers/hetzner/fake/manual-clock";

const metrics = {
  start: "2026-10-29T12:00:00.000Z",
  end: "2026-10-29T12:01:00.000Z",
  stepSeconds: 30,
  series: {
    cpu: [
      { time: 1000, value: 100 },
      { time: 31_000, value: 300 },
    ],
    "network.0.bandwidth.in": [
      { time: 1000, value: 1000 },
      { time: 31_000, value: 3000 },
    ],
    "network.0.bandwidth.out": [
      { time: 1000, value: 10 },
      { time: 31_000, value: 30 },
    ],
  },
};

describe("server metrics", () => {
  it("reports CPU as a share of all cores", () => {
    const [cpu] = toMetricSeries(metrics, "cpu", 4);
    expect(cpu?.points).toEqual([
      { t: 1000, v: 25 },
      { t: 31_000, v: 75 },
    ]);
  });

  it("summarises CPU load and network volume", () => {
    const summary = summarizeMetrics({
      cpu: toMetricSeries(metrics, "cpu", 4),
      network: toMetricSeries(metrics, "network", 4),
      stepSeconds: 30,
    });
    expect(summary).toEqual({
      cpuAveragePercent: 50,
      cpuMaxPercent: 75,
      networkInBytes: 120_000,
      networkOutBytes: 1200,
    });
  });

  it("joins CPU and network into live points", () => {
    const points = toLivePoints([
      ...toMetricSeries(metrics, "cpu", 2),
      ...toMetricSeries(metrics, "network", 2),
    ]);
    expect(points.at(-1)).toEqual({
      t: 31_000,
      cpu: 100,
      netIn: 3000,
      netOut: 30,
    });
  });

  it("shares one load between callers until it expires, and forgets failures", async () => {
    let now = 0;
    let loads = 0;
    const cache = createTtlCache<number>(() => now);
    const load = () => {
      loads += 1;
      return Promise.resolve(loads);
    };
    expect(
      await Promise.all([
        cache.get("a", 1000, load),
        cache.get("a", 1000, load),
      ]),
    ).toEqual([1, 1]);
    now = 1500;
    expect(await cache.get("a", 1000, load)).toBe(2);
    await expect(
      cache.get("b", 1000, () => Promise.reject(new Error("rate limited"))),
    ).rejects.toThrow("rate limited");
    expect(await cache.get("b", 1000, load)).toBe(3);
  });

  it("streams on an interval until the signal aborts", async () => {
    const clock = createManualClock();
    const controller = new AbortController();
    let calls = 0;
    const stream = watchLiveMetrics(
      () => {
        calls += 1;
        return Promise.resolve([{ t: calls, cpu: 1, netIn: 2, netOut: 3 }]);
      },
      { intervalMs: 10_000, signal: controller.signal, clock },
    );
    expect((await stream.next()).value).toEqual([
      { t: 1, cpu: 1, netIn: 2, netOut: 3 },
    ]);
    const second = stream.next();
    await clock.advance(10_000);
    expect((await second).value).toMatchObject([{ t: 2 }]);
    const third = stream.next();
    controller.abort();
    expect((await third).done).toBe(true);
  });
});
