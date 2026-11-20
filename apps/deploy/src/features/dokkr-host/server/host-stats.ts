import { readFile, stat, statfs } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { CpuInfo } from "node:os";

export function cpuTimes(cpus: CpuInfo[]) {
  let idle = 0;
  let total = 0;
  for (const { times } of cpus) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, total };
}

export function cpuPercent(
  before: ReturnType<typeof cpuTimes>,
  after: ReturnType<typeof cpuTimes>,
) {
  const total = after.total - before.total;
  if (total <= 0) return 0;
  const busy = 1 - (after.idle - before.idle) / total;
  return Math.round(Math.min(1, Math.max(0, busy)) * 100);
}

let lastSample: { at: number; times: ReturnType<typeof cpuTimes> } | null =
  null;

// CPU use is a difference between two samples. A stale sample gets a fresh one 250 ms earlier.
async function cpuUsage() {
  if (!lastSample || Date.now() - lastSample.at > 60_000) {
    lastSample = { at: Date.now(), times: cpuTimes(os.cpus()) };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const times = cpuTimes(os.cpus());
  const percent = cpuPercent(lastSample.times, times);
  lastSample = { at: Date.now(), times };
  return percent;
}

async function rootDisk() {
  const fs = await statfs("/");
  return {
    totalBytes: fs.blocks * fs.bsize,
    freeBytes: fs.bavail * fs.bsize,
  };
}

// ops/mvp/deploy.sh writes the built commit into .output/COMMIT. Development has no such file.
async function runningBuild() {
  const file = path.join(process.cwd(), ".output", "COMMIT");
  try {
    const [sha, info] = await Promise.all([readFile(file, "utf8"), stat(file)]);
    return { commit: sha.trim().slice(0, 7), deployedAt: info.mtime };
  } catch {
    return null;
  }
}

function publicIpv4() {
  return (
    Object.values(os.networkInterfaces())
      .flatMap((entries) => entries ?? [])
      .find((entry) => entry.family === "IPv4" && !entry.internal)?.address ??
    null
  );
}

export async function readHostStats() {
  const [cpuPercentNow, disk, build] = await Promise.all([
    cpuUsage(),
    rootDisk(),
    runningBuild(),
  ]);
  return {
    hostname: os.hostname(),
    ipv4: publicIpv4(),
    cores: os.cpus().length,
    cpuPercent: cpuPercentNow,
    load: os.loadavg().map((value) => Math.round(value * 100) / 100),
    memory: { totalBytes: os.totalmem(), availableBytes: os.freemem() },
    disk,
    uptimeSeconds: Math.round(os.uptime()),
    build,
  };
}
