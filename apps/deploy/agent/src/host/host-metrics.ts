import type { HostMetrics } from "~/features/apps/host-protocol";
import { DOCKER_NETWORK } from "~/features/apps/engine/host-runtime";

import type { HostRuntime } from "./host-context";
import { syncAddresses } from "./app-lifecycle";
import { dataVolumeName } from "./containers";
import { createHostFactsReader } from "./host-facts";
import { readHostState } from "./host-state";

type AppMetrics = HostMetrics["apps"][number];

const UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
  kib: 2 ** 10,
  mib: 2 ** 20,
  gib: 2 ** 30,
  tib: 2 ** 40,
};

// "33.43MiB", "1.2GB", "0B" from docker stats.
export function parseSize(text: string) {
  const match = /^([\d.]+)\s*([a-z]+)$/i.exec(text.trim());
  if (!match?.[1] || !match[2]) return 0;
  const unit = UNITS[match[2].toLowerCase()];
  return unit === undefined ? 0 : Math.round(Number(match[1]) * unit);
}

export interface ContainerStats {
  name: string;
  cpuPercent: number;
  memoryBytes: number;
  memoryLimitBytes: number;
}

// One JSON object per line: `docker stats --no-stream --format json`.
export function parseDockerStats(output: string): ContainerStats[] {
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{"))
    .map((line) => {
      const row = JSON.parse(line) as Record<string, string | undefined>;
      const [used = "0B", limit = "0B"] = (row.MemUsage ?? "").split("/");
      return {
        name: row.Name ?? row.Container ?? "",
        cpuPercent: Math.max(0, Number.parseFloat(row.CPUPerc ?? "0") || 0),
        memoryBytes: parseSize(used),
        memoryLimitBytes: parseSize(limit),
      };
    });
}

export interface ContainerInspect {
  name: string;
  state: AppMetrics["state"];
  image: string | null;
  restarts: number;
  memoryLimitBytes: number;
  address: string | null;
}

interface RawInspect {
  Name?: string;
  RestartCount?: number;
  State?: { Status?: string; Health?: { Status?: string } };
  Config?: { Image?: string };
  HostConfig?: { Memory?: number };
  NetworkSettings?: { Networks?: Record<string, { IPAddress?: string }> };
}

function stateOf(raw: RawInspect): AppMetrics["state"] {
  switch (raw.State?.Status) {
    case "running":
      return raw.State.Health?.Status === "starting" ? "starting" : "running";
    case "restarting":
      return "restarting";
    case "created":
      return "starting";
    default:
      return "exited";
  }
}

// Docker reports "" for a container that is not on the network (stopped).
function addressOf(raw: RawInspect) {
  const address = raw.NetworkSettings?.Networks?.[DOCKER_NETWORK]?.IPAddress;
  return address === undefined || address === "" ? null : address;
}

// `docker inspect --type container a b` prints a JSON array of the containers it found.
export function parseDockerInspect(output: string): ContainerInspect[] {
  const text = output.trim();
  if (!text.startsWith("[")) return [];
  return (JSON.parse(text) as RawInspect[]).map((raw) => ({
    name: (raw.Name ?? "").replace(/^\//, ""),
    state: stateOf(raw),
    image: raw.Config?.Image ?? null,
    restarts: raw.RestartCount ?? 0,
    memoryLimitBytes: raw.HostConfig?.Memory ?? 0,
    address: addressOf(raw),
  }));
}

// The first line of /proc/stat: "cpu user nice system idle iowait irq softirq steal ...".
export function parseCpuTimes(procStat: string) {
  const fields = (procStat.split("\n")[0] ?? "")
    .trim()
    .split(/\s+/)
    .slice(1, 9)
    .map(Number);
  const total = fields.reduce((sum, value) => sum + (value || 0), 0);
  const idle = (fields[3] ?? 0) + (fields[4] ?? 0);
  return { total, idle };
}

export function parseMeminfo(text: string) {
  const value = (key: string) => {
    const match = new RegExp(`^${key}:\\s+(\\d+) kB`, "m").exec(text);
    return match?.[1] ? Number(match[1]) * 1024 : 0;
  };
  const total = value("MemTotal");
  return { total, used: Math.max(0, total - value("MemAvailable")) };
}

interface RawDiskUsage {
  Images?: {
    Repository?: string;
    Tag?: string;
    Size?: string;
    UniqueSize?: string;
  }[];
  Volumes?: { Name?: string; Size?: string }[];
}

// `docker system df -v --format json`. An image counts only the layers no other image shares,
// which is what removing the app frees.
export function parseDockerDiskUsage(output: string) {
  const images = new Map<string, number>();
  const volumes = new Map<string, number>();
  const text = output.trim();
  if (!text.startsWith("{")) return { images, volumes };
  const raw = JSON.parse(text) as RawDiskUsage;
  for (const image of raw.Images ?? []) {
    if (!image.Repository || !image.Tag || image.Tag === "<none>") continue;
    images.set(
      `${image.Repository}:${image.Tag}`,
      parseSize(image.UniqueSize ?? image.Size ?? ""),
    );
  }
  for (const volume of raw.Volumes ?? []) {
    if (volume.Name) volumes.set(volume.Name, parseSize(volume.Size ?? ""));
  }
  return { images, volumes };
}

// Docker walks every volume to size it, which takes seconds on a busy server.
export const APP_DISK_REFRESH_MS = 10 * 60 * 1000;

// Collects the heartbeat metrics: the server, then each app's live container.
// CPU is the average since the previous heartbeat.
export function createHostMetricsCollector(runtime: HostRuntime) {
  const { ctx } = runtime;
  let previousCpu: { total: number; idle: number } | null = null;
  const hostFacts = createHostFactsReader(ctx);
  let appDisk: ReturnType<typeof parseDockerDiskUsage> | null = null;
  let appDiskAt: number | null = null;
  let measuring = false;

  // Runs beside the heartbeat. The heartbeat sends the last sizes and never waits for new ones.
  function refreshAppDisk() {
    const now = ctx.now().getTime();
    if (measuring) return;
    if (appDiskAt !== null && now - appDiskAt < APP_DISK_REFRESH_MS) return;
    measuring = true;
    appDiskAt = now;
    ctx
      .run("docker", ["system", "df", "-v", "--format", "json"])
      .then((result) => {
        if (result.code === 0) appDisk = parseDockerDiskUsage(result.stdout);
      })
      .catch((error: unknown) => {
        ctx.log(
          `Could not read app disk usage: ${error instanceof Error ? error.message : "error"}`,
        );
      })
      .finally(() => {
        measuring = false;
      });
  }

  async function cpuPercent() {
    const now = parseCpuTimes((await ctx.files.read("/proc/stat")) ?? "");
    const before = previousCpu;
    previousCpu = now;
    if (!before || now.total <= before.total) return 0;
    const busy = 1 - (now.idle - before.idle) / (now.total - before.total);
    return Math.min(100, Math.max(0, busy * 100));
  }

  async function disk() {
    const result = await ctx.run("df", [
      "-B1",
      "--output=size,used,avail",
      "/",
    ]);
    const [, values] = result.stdout.trim().split("\n");
    const [size = 0, used = 0, avail] = (values ?? "")
      .trim()
      .split(/\s+/)
      .map(Number);
    return {
      total: size || 0,
      used: used || 0,
      free: avail !== undefined && Number.isFinite(avail) ? avail : null,
    };
  }

  async function apps(): Promise<AppMetrics[]> {
    const state = await readHostState(ctx);
    const live = Object.entries(state.apps);
    if (live.length === 0) return [];
    const names = live.map(([, app]) => app.container);
    const inspected = parseDockerInspect(
      (await ctx.run("docker", ["inspect", "--type", "container", ...names]))
        .stdout,
    );
    const byName = new Map(inspected.map((row) => [row.name, row]));
    const running = inspected
      .filter((row) => row.state !== "exited")
      .map((row) => row.name);
    const stats =
      running.length === 0
        ? []
        : parseDockerStats(
            (
              await ctx.run("docker", [
                "stats",
                "--no-stream",
                "--format",
                "json",
                ...running,
              ])
            ).stdout,
          );
    const statsByName = new Map(stats.map((row) => [row.name, row]));

    const addresses = Object.fromEntries(
      live.map(([slug, app]) => [
        slug,
        byName.get(app.container)?.address ?? null,
      ]),
    );
    await syncAddresses(runtime, addresses).catch((error: unknown) => {
      ctx.log(
        `Could not update app addresses: ${error instanceof Error ? error.message : "error"}`,
      );
    });

    return live.map(([slug, app]): AppMetrics => {
      const row = byName.get(app.container);
      const usage = statsByName.get(app.container);
      const image = row?.image ?? app.image;
      const imageBytes = image ? appDisk?.images.get(image) : undefined;
      const dataBytes = appDisk?.volumes.get(dataVolumeName(slug));
      return {
        ...(imageBytes === undefined ? {} : { imageBytes }),
        ...(dataBytes === undefined ? {} : { dataBytes }),
        appSlug: slug,
        state: row ? row.state : "missing",
        image,
        cpuPercent: usage?.cpuPercent ?? 0,
        memoryBytes: usage?.memoryBytes ?? 0,
        // HostConfig.Memory is 0 when the container has no limit.
        memoryLimitBytes:
          row && row.memoryLimitBytes > 0
            ? row.memoryLimitBytes
            : (usage?.memoryLimitBytes ?? 0),
        restarts: row?.restarts ?? 0,
      };
    });
  }

  return async function collect(): Promise<HostMetrics> {
    const memory = parseMeminfo((await ctx.files.read("/proc/meminfo")) ?? "");
    refreshAppDisk();
    const space = await disk().catch(() => ({ total: 0, used: 0, free: null }));
    const host = await hostFacts();
    return {
      ...(host ? { host } : {}),
      cpuPercent: await cpuPercent(),
      memoryUsedBytes: memory.used,
      memoryTotalBytes: memory.total,
      diskUsedBytes: space.used,
      diskTotalBytes: space.total,
      ...(space.free === null ? {} : { diskFreeBytes: space.free }),
      apps: await apps().catch((error: unknown) => {
        ctx.log(
          `Could not read app metrics: ${error instanceof Error ? error.message : "error"}`,
        );
        return [];
      }),
    };
  };
}
