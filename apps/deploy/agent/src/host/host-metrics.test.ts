import { describe, expect, it } from "vitest";
import {
  CADDY_LAST_GOOD_PATH,
  HOST_STATE_PATH,
} from "~/features/apps/engine/host-runtime";
import { hostMetricsSchema } from "~/features/apps/host-protocol";

import type { HostState } from "./host-state";
import {
  APP_DISK_REFRESH_MS,
  createHostMetricsCollector,
  parseCpuTimes,
  parseDockerDiskUsage,
  parseDockerInspect,
  parseDockerStats,
  parseMeminfo,
  parseSize,
} from "./host-metrics";
import { createHostTestContext } from "./host-test-context";

// Output of `docker stats --no-stream --format json` from Docker 27 and 29.
const STATS = `{"BlockIO":"7.68MB / 0B","CPUPerc":"12.37%","Container":"web-6f2b7a3e","ID":"3c1d9c9a7b2e","MemPerc":"6.53%","MemUsage":"33.43MiB / 512MiB","Name":"web-6f2b7a3e","NetIO":"8.29kB / 1.84kB","PIDs":"11"}
{"BlockIO":"0B / 0B","CPUPerc":"0.00%","Container":"shop-11aa22bb","ID":"9f0e1d2c3b4a","MemPerc":"0.98%","MemUsage":"1.004GiB / 1GiB","Name":"shop-11aa22bb","NetIO":"1.2MB / 3.4MB","PIDs":"4"}
`;

function inspectRow(input: {
  name: string;
  status: string;
  restarts: number;
  memory: number;
  ip: string;
  health?: string;
}) {
  return {
    Id: "3c1d9c9a7b2e0000",
    Name: `/${input.name}`,
    RestartCount: input.restarts,
    State: {
      Status: input.status,
      Running: input.status === "running",
      ...(input.health ? { Health: { Status: input.health } } : {}),
    },
    Config: { Image: `orbit/${input.name.split("-")[0]}:1`, Labels: {} },
    HostConfig: { Memory: input.memory, NanoCpus: 500_000_000 },
    NetworkSettings: { Networks: { orbit: { IPAddress: input.ip } } },
  };
}

// Part of `docker system df -v --format json` from Docker 29.
const DISK_USAGE = JSON.stringify({
  Images: [
    { Repository: "orbit/web", Tag: "1", Size: "1.2GB", UniqueSize: "1.1GB" },
    { Repository: "orbit/web", Tag: "<none>", Size: "900MB" },
  ],
  Volumes: [
    { Name: "orbit-data-web", Size: "120MB" },
    { Name: "buildx_buildkit_orbit-builder-v30_state", Size: "N/A" },
  ],
});

const PROC_STAT_1 = "cpu  1000 0 500 8000 500 0 0 0 0 0\ncpu0 1 2 3\n";
const PROC_STAT_2 = "cpu  1600 0 700 8600 600 0 0 0 0 0\ncpu0 1 2 3\n";
const MEMINFO =
  "MemTotal:        3915880 kB\nMemFree:          212000 kB\nMemAvailable:    2915880 kB\n";

describe("host metrics parsing", () => {
  it("parses docker stats JSON lines", () => {
    expect(parseDockerStats(STATS)).toEqual([
      {
        name: "web-6f2b7a3e",
        cpuPercent: 12.37,
        memoryBytes: Math.round(33.43 * 2 ** 20),
        memoryLimitBytes: 512 * 2 ** 20,
      },
      {
        name: "shop-11aa22bb",
        cpuPercent: 0,
        memoryBytes: Math.round(1.004 * 2 ** 30),
        memoryLimitBytes: 2 ** 30,
      },
    ]);
    expect(parseSize("1.2MB")).toBe(1_200_000);
    expect(parseSize("0B")).toBe(0);
    expect(parseSize("--")).toBe(0);
  });

  it("maps docker inspect states and restart counts", () => {
    const rows = parseDockerInspect(
      JSON.stringify([
        inspectRow({
          name: "web-1",
          status: "running",
          restarts: 0,
          memory: 536870912,
          ip: "172.18.0.2",
        }),
        inspectRow({
          name: "api-1",
          status: "running",
          restarts: 1,
          memory: 0,
          ip: "172.18.0.3",
          health: "starting",
        }),
        inspectRow({
          name: "job-1",
          status: "restarting",
          restarts: 7,
          memory: 0,
          ip: "",
        }),
        inspectRow({
          name: "old-1",
          status: "exited",
          restarts: 2,
          memory: 0,
          ip: "",
        }),
      ]),
    );
    expect(
      rows.map((row) => [row.name, row.state, row.restarts, row.address]),
    ).toEqual([
      ["web-1", "running", 0, "172.18.0.2"],
      ["api-1", "starting", 1, "172.18.0.3"],
      ["job-1", "restarting", 7, null],
      ["old-1", "exited", 2, null],
    ]);
    expect(parseDockerInspect("")).toEqual([]);
  });

  it("reads each image's own size and each volume's size from docker system df", () => {
    const usage = parseDockerDiskUsage(DISK_USAGE);
    expect([...usage.images]).toEqual([["orbit/web:1", 1_100_000_000]]);
    expect([...usage.volumes]).toEqual([
      ["orbit-data-web", 120_000_000],
      ["buildx_buildkit_orbit-builder-v30_state", 0],
    ]);
    expect(parseDockerDiskUsage("").images.size).toBe(0);
  });

  it("reads CPU times and memory from /proc", () => {
    expect(parseCpuTimes(PROC_STAT_1)).toEqual({ total: 10_000, idle: 8_500 });
    expect(parseMeminfo(MEMINFO)).toEqual({
      total: 3915880 * 1024,
      used: 1_000_000 * 1024,
    });
  });
});

describe("host metrics collector", () => {
  const state: HostState = {
    routes: [{ domain: "web.example.com", appSlug: "web", port: 3000 }],
    apps: {
      web: {
        container: "web-6f2b7a3e",
        image: "orbit/web:1",
        address: "172.18.0.2",
      },
      gone: {
        container: "gone-12345678",
        image: "orbit/gone:1",
        address: "172.18.0.9",
      },
    },
    startCommands: {},
  };

  it("reports the server and each app, and repairs a changed container address", async () => {
    const host = createHostTestContext({
      files: {
        [HOST_STATE_PATH]: JSON.stringify(state),
        "/proc/stat": PROC_STAT_1,
        "/proc/meminfo": MEMINFO,
      },
      respond: (call) => {
        if (call.command === "df") {
          return {
            stdout: "    1B-blocks       Used\n40000000000 12000000000\n",
          };
        }
        if (call.args[0] === "inspect") {
          return {
            code: 1,
            stdout: JSON.stringify([
              inspectRow({
                name: "web-6f2b7a3e",
                status: "running",
                restarts: 3,
                memory: 536870912,
                ip: "172.18.0.5",
              }),
            ]),
            stderr: "Error: No such container: gone-12345678",
          };
        }
        if (call.args[0] === "stats") return { stdout: STATS };
        return undefined;
      },
    });
    const collect = createHostMetricsCollector(host.runtime);
    const first = await collect();
    expect(first.cpuPercent).toBe(0);
    host.files.set("/proc/stat", PROC_STAT_2);
    const metrics = await collect();
    expect(hostMetricsSchema.safeParse(metrics).success).toBe(true);
    // 800 busy of 1500 jiffies since the last heartbeat.
    expect(metrics.cpuPercent).toBeCloseTo((800 / 1500) * 100);
    expect(metrics).toMatchObject({
      memoryTotalBytes: 3915880 * 1024,
      memoryUsedBytes: 1_000_000 * 1024,
      diskTotalBytes: 40_000_000_000,
      diskUsedBytes: 12_000_000_000,
    });
    expect(metrics.apps).toEqual([
      {
        appSlug: "web",
        state: "running",
        image: "orbit/web:1",
        cpuPercent: 12.37,
        memoryBytes: Math.round(33.43 * 2 ** 20),
        memoryLimitBytes: 536870912,
        restarts: 3,
      },
      {
        appSlug: "gone",
        state: "missing",
        image: "orbit/gone:1",
        cpuPercent: 0,
        memoryBytes: 0,
        memoryLimitBytes: 0,
        restarts: 0,
      },
    ]);
    expect(host.lines()).toContain(
      "docker stats --no-stream --format json web-6f2b7a3e",
    );
    // web came back with a new address after a crash. Caddy follows it.
    expect(host.files.get(CADDY_LAST_GOOD_PATH)).toContain(
      '"dial": "172.18.0.5:3000"',
    );
  });

  it("adds free disk space and app sizes, measured at most every 10 minutes", async () => {
    const host = createHostTestContext({
      files: {
        [HOST_STATE_PATH]: JSON.stringify(state),
        "/proc/stat": PROC_STAT_1,
        "/proc/meminfo": MEMINFO,
      },
      respond: (call) => {
        if (call.command === "df") {
          return {
            stdout:
              "    1B-blocks        Used      Avail\n40000000000 30000000000 8000000000\n",
          };
        }
        if (call.args[0] === "inspect") {
          return {
            stdout: JSON.stringify([
              inspectRow({
                name: "web-6f2b7a3e",
                status: "running",
                restarts: 0,
                memory: 536870912,
                ip: "172.18.0.2",
              }),
            ]),
          };
        }
        if (call.args[0] === "stats") return { stdout: STATS };
        if (call.args[0] === "system") return { stdout: DISK_USAGE };
        return undefined;
      },
    });
    const measured = () =>
      host
        .lines()
        .filter((line) => line === "docker system df -v --format json").length;
    const collect = createHostMetricsCollector(host.runtime);
    await collect();
    const metrics = await collect();
    expect(hostMetricsSchema.safeParse(metrics).success).toBe(true);
    expect(metrics.diskFreeBytes).toBe(8_000_000_000);
    expect(metrics.apps[0]).toMatchObject({
      appSlug: "web",
      imageBytes: 1_100_000_000,
      dataBytes: 120_000_000,
    });
    expect(metrics.apps[1]).not.toHaveProperty("imageBytes");
    expect(measured()).toBe(1);

    await host.runtime.ctx.sleep(APP_DISK_REFRESH_MS);
    await collect();
    expect(measured()).toBe(2);
  });
});
