import type { MetricWindow } from "~/features/servers/servers";
import type { Clock } from "~/providers/hetzner/clock";
import type {
  MetricType,
  ServerMetrics,
} from "~/providers/hetzner/resources/servers";
import { METRIC_WINDOWS } from "~/features/servers/servers";
import { systemClock } from "~/providers/hetzner/clock";

export interface MetricPoint {
  t: number;
  v: number;
}

export interface MetricSeries {
  key: string;
  label: string;
  unit: "%" | "B/s" | "IOPS" | "pps";
  points: MetricPoint[];
}

const SERIES_BY_TYPE: Record<
  MetricType,
  { key: string; source: string; label: string; unit: MetricSeries["unit"] }[]
> = {
  cpu: [{ key: "cpu", source: "cpu", label: "CPU", unit: "%" }],
  disk: [
    {
      key: "diskRead",
      source: "disk.0.bandwidth.read",
      label: "Disk read",
      unit: "B/s",
    },
    {
      key: "diskWrite",
      source: "disk.0.bandwidth.write",
      label: "Disk write",
      unit: "B/s",
    },
    {
      key: "diskReadIops",
      source: "disk.0.iops.read",
      label: "Read IOPS",
      unit: "IOPS",
    },
    {
      key: "diskWriteIops",
      source: "disk.0.iops.write",
      label: "Write IOPS",
      unit: "IOPS",
    },
  ],
  network: [
    {
      key: "netIn",
      source: "network.0.bandwidth.in",
      label: "Network in",
      unit: "B/s",
    },
    {
      key: "netOut",
      source: "network.0.bandwidth.out",
      label: "Network out",
      unit: "B/s",
    },
    {
      key: "netInPps",
      source: "network.0.pps.in",
      label: "Packets in",
      unit: "pps",
    },
    {
      key: "netOutPps",
      source: "network.0.pps.out",
      label: "Packets out",
      unit: "pps",
    },
  ],
};

// Hetzner reports CPU per vCPU (100 = one core). Orbit shows the share of all cores.
export function toMetricSeries(
  metrics: ServerMetrics,
  type: MetricType,
  cores: number,
): MetricSeries[] {
  return SERIES_BY_TYPE[type].map((entry) => ({
    key: entry.key,
    label: entry.label,
    unit: entry.unit,
    points: (metrics.series[entry.source] ?? []).map((point) => ({
      t: point.time,
      v:
        entry.unit === "%"
          ? Math.min(100, point.value / Math.max(1, cores))
          : point.value,
    })),
  }));
}

export function metricRange(window: MetricWindow, now: number) {
  const spec = METRIC_WINDOWS[window];
  return {
    start: new Date(now - spec.ms),
    end: new Date(now),
    stepSeconds: spec.stepSeconds,
  };
}

function stats(points: MetricPoint[]) {
  if (points.length === 0) return { average: null, max: null };
  const sum = points.reduce((total, point) => total + point.v, 0);
  return {
    average: sum / points.length,
    max: Math.max(...points.map((point) => point.v)),
  };
}

const round = (value: number | null, digits = 1) =>
  value === null ? null : Number(value.toFixed(digits));

// A short summary for agents: CPU load and network volume over the window.
export function summarizeMetrics(input: {
  cpu: MetricSeries[];
  network: MetricSeries[];
  stepSeconds: number;
}) {
  const cpu = stats(
    input.cpu.find((series) => series.key === "cpu")?.points ?? [],
  );
  const total = (key: string) => {
    const points =
      input.network.find((series) => series.key === key)?.points ?? [];
    return Math.round(
      points.reduce((sum, point) => sum + point.v * input.stepSeconds, 0),
    );
  };
  return {
    cpuAveragePercent: round(cpu.average),
    cpuMaxPercent: round(cpu.max),
    networkInBytes: total("netIn"),
    networkOutBytes: total("netOut"),
  };
}

// Caches loads per key. Parallel callers share one load, so many viewers cost one Hetzner request.
export function createTtlCache<T>(now: () => number = Date.now) {
  const entries = new Map<string, { expiresAt: number; value: Promise<T> }>();
  return {
    get(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
      const time = now();
      for (const [entryKey, entry] of entries) {
        if (entry.expiresAt <= time) entries.delete(entryKey);
      }
      const hit = entries.get(key);
      if (hit) return hit.value;
      const value = load();
      entries.set(key, { expiresAt: time + ttlMs, value });
      // A failed load is not cached, so the next caller tries again.
      value.catch(() => {
        if (entries.get(key)?.value === value) entries.delete(key);
      });
      return value;
    },
  };
}

export interface LivePoint {
  t: number;
  cpu: number;
  netIn: number;
  netOut: number;
}

export function toLivePoints(series: MetricSeries[]): LivePoint[] {
  const byKey = (key: string) =>
    new Map(
      (series.find((entry) => entry.key === key)?.points ?? []).map((point) => [
        point.t,
        point.v,
      ]),
    );
  const cpu = byKey("cpu");
  const netIn = byKey("netIn");
  const netOut = byKey("netOut");
  return [...cpu.keys()]
    .sort((a, b) => a - b)
    .map((t) => ({
      t,
      cpu: cpu.get(t) ?? 0,
      netIn: netIn.get(t) ?? 0,
      netOut: netOut.get(t) ?? 0,
    }));
}

// Yields the recent points at once, then again every interval. A failed load skips one beat.
export async function* watchLiveMetrics(
  load: () => Promise<LivePoint[]>,
  options: { intervalMs: number; signal?: AbortSignal; clock?: Clock },
): AsyncGenerator<LivePoint[]> {
  const clock = options.clock ?? systemClock;
  while (!options.signal?.aborted) {
    try {
      yield await load();
    } catch (error) {
      console.error("Live server metrics failed", error);
    }
    try {
      await clock.sleep(options.intervalMs, options.signal);
    } catch {
      return;
    }
  }
}
