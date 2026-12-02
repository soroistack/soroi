import { formatCents } from "~/features/billing/format-money";
import { DISK_WARNING_PERCENT } from "~/features/servers/disk-usage";

export interface MetricSample {
  at: Date;
  cpuPercent: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  // memoryLimitBytes is missing from samples taken before Dokkr recorded it.
  apps: {
    appSlug: string;
    cpuPercent: number;
    memoryBytes: number;
    memoryLimitBytes?: number;
  }[];
}

export interface PricedServerType {
  name: string;
  cores: number;
  memoryGb: number;
  // Selling price in the server's location. Null when it cannot be ordered there.
  monthlyCents: number | null;
}

export interface AdviceInput {
  samples: readonly MetricSample[];
  now: Date;
  current: PricedServerType;
  // Types the server can resize to: same location, architecture and group.
  candidates: readonly PricedServerType[];
  apps: readonly { slug: string; name: string }[];
  // The root disk from the agent's last report, as `df` counts it. Null before the first report.
  diskPercent?: number | null;
}

export type Advice =
  | { kind: "collecting"; message: string }
  | {
      kind: "cpu" | "memory";
      message: string;
      upgrade: { serverType: string; deltaMonthlyCents: number } | null;
      moveApp: string | null;
    }
  | { kind: "room"; message: string };

export const ADVICE_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CPU_BUSY_PERCENT = 80;
export const MEMORY_BUSY_PERCENT = 85;
export const MIN_SAMPLES = 12;
// "Room for more apps" needs most of a day of data.
const ROOM_MIN_SPAN_MS = 20 * 60 * 60 * 1000;

function average(values: readonly number[]) {
  return values.length === 0
    ? 0
    : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function cheapest(types: readonly PricedServerType[]) {
  return (
    [...types]
      .filter((type) => type.monthlyCents !== null)
      .sort(
        (a, b) =>
          (a.monthlyCents ?? 0) - (b.monthlyCents ?? 0) ||
          a.memoryGb - b.memoryGb,
      )[0] ?? null
  );
}

// 24-hour averages of a server and its apps, and plain advice: upgrade, move an app, or room to spare.
export function adviseServer(input: AdviceInput) {
  const since = input.now.getTime() - ADVICE_WINDOW_MS;
  const samples = input.samples.filter(
    (sample) => sample.at.getTime() >= since,
  );
  const cpuAvg = average(samples.map((sample) => sample.cpuPercent));
  const memoryAvg = average(
    samples.map((sample) =>
      sample.memoryTotalBytes > 0
        ? (sample.memoryUsedBytes / sample.memoryTotalBytes) * 100
        : 0,
    ),
  );
  const names = new Map(input.apps.map((app) => [app.slug, app.name]));
  const apps = input.apps
    .map((app) => {
      const points = samples.flatMap((sample) =>
        sample.apps.filter((entry) => entry.appSlug === app.slug),
      );
      return {
        slug: app.slug,
        name: app.name,
        cpuAvgPercent: round(average(points.map((point) => point.cpuPercent))),
        memoryAvgBytes: Math.round(
          average(points.map((point) => point.memoryBytes)),
        ),
      };
    })
    .sort((a, b) => b.cpuAvgPercent - a.cpuAvgPercent);

  const advice: Advice[] = [];
  if (samples.length < MIN_SAMPLES) {
    advice.push({
      kind: "collecting",
      message:
        "Soroi Deploy needs about an hour of data before it gives advice.",
    });
  } else {
    const heaviestCpu = apps[0];
    const heaviestMemory = [...apps].sort(
      (a, b) => b.memoryAvgBytes - a.memoryAvgBytes,
    )[0];
    if (cpuAvg >= CPU_BUSY_PERCENT) {
      const upgrade = cheapest(
        input.candidates.filter(
          (type) =>
            type.cores > input.current.cores &&
            type.memoryGb >= input.current.memoryGb,
        ),
      );
      advice.push(
        busyAdvice("cpu", `CPU averaged ${Math.round(cpuAvg)}% over 24 h`, {
          upgrade,
          current: input.current,
          move: apps.length >= 2 ? heaviestCpu : undefined,
          names,
        }),
      );
    }
    if (memoryAvg >= MEMORY_BUSY_PERCENT) {
      const upgrade = cheapest(
        input.candidates.filter(
          (type) =>
            type.memoryGb > input.current.memoryGb &&
            type.cores >= input.current.cores,
        ),
      );
      advice.push(
        busyAdvice(
          "memory",
          `Memory use averaged ${Math.round(memoryAvg)}% over 24 h`,
          {
            upgrade,
            current: input.current,
            move: apps.length >= 2 ? heaviestMemory : undefined,
            names,
          },
        ),
      );
    }
    const first = samples.reduce(
      (min, sample) => Math.min(min, sample.at.getTime()),
      Number.POSITIVE_INFINITY,
    );
    if (
      advice.length === 0 &&
      cpuAvg < 20 &&
      memoryAvg < 40 &&
      // Another app needs space for its image and builds, which a nearly full disk lacks.
      (input.diskPercent ?? 0) < DISK_WARNING_PERCENT &&
      input.now.getTime() - first >= ROOM_MIN_SPAN_MS
    ) {
      advice.push({
        kind: "room",
        message: `CPU averaged ${Math.round(cpuAvg)}% and memory ${Math.round(memoryAvg)}% over 24 h: there is room for more apps on this server.`,
      });
    }
  }

  return {
    samples: samples.length,
    cpuAvgPercent: round(cpuAvg),
    memoryAvgPercent: round(memoryAvg),
    apps,
    advice,
  };
}

function busyAdvice(
  kind: "cpu" | "memory",
  headline: string,
  input: {
    upgrade: PricedServerType | null;
    current: PricedServerType;
    move: { slug: string } | undefined;
    names: Map<string, string>;
  },
): Advice {
  const delta =
    input.upgrade?.monthlyCents != null && input.current.monthlyCents !== null
      ? input.upgrade.monthlyCents - input.current.monthlyCents
      : null;
  const options = [
    ...(input.upgrade && delta !== null
      ? [
          `upgrade to ${input.upgrade.name.toUpperCase()} (${delta >= 0 ? "+" : "−"}${formatCents(Math.abs(delta))}/mo)`,
        ]
      : []),
    ...(input.move
      ? [
          `move ${input.names.get(input.move.slug) ?? input.move.slug} to a new server`,
        ]
      : []),
  ];
  return {
    kind,
    message:
      options.length > 0
        ? `${headline}: ${options.join(" or ")}.`
        : `${headline}. This server has no larger type to move to: move an app to a new server.`,
    upgrade:
      input.upgrade && delta !== null
        ? { serverType: input.upgrade.name, deltaMonthlyCents: delta }
        : null,
    moveApp: input.move?.slug ?? null,
  };
}

function round(value: number) {
  return Math.round(value * 10) / 10;
}
