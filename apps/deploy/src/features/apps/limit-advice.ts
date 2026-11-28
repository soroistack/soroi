import type { MetricSample } from "~/features/apps/server-advice";
import { DEFAULT_APP_CPUS } from "~/features/apps/apps";
import {
  CPU_PRESETS,
  cpuPresetLabel,
  MEMORY_PRESETS_MB,
  memoryPresetLabel,
} from "~/features/apps/components/settings-form";
import {
  ADVICE_WINDOW_MS,
  CPU_BUSY_PERCENT,
  MEMORY_BUSY_PERCENT,
  MIN_SAMPLES,
} from "~/features/apps/server-advice";

export const LIMIT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// A limit suggestion needs a full day of samples, so a quiet night is not the whole picture.
export const LIMIT_MIN_SPAN_MS = 24 * 60 * 60 * 1000;
export const MEMORY_RAISE_AT = 0.9;
export const CPU_RAISE_AT = 0.9;
const MIB = 1024 * 1024;

export interface LimitedApp {
  id: string;
  slug: string;
  name: string;
  memoryMb: number;
  cpus: number;
}

export interface LimitChange {
  direction: "raise" | "lower";
  current: number;
  suggested: number;
}

export interface AppLimitAdvice {
  appId: string;
  memory: (LimitChange & { peakBytes: number }) | null;
  cpu: (LimitChange & { p95Cores: number }) | null;
  message: string;
  short: string;
}

function percentile(values: readonly number[], share: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0
  );
}

// The smallest preset that holds `needed`. Above the presets, whole steps of the largest one's unit.
function presetFor(presets: readonly number[], needed: number, step: number) {
  return (
    presets.find((preset) => preset >= needed) ??
    Math.ceil(needed / step) * step
  );
}

function formatBytes(bytes: number) {
  const mb = bytes / MIB;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

function memoryChange(app: LimitedApp, peakBytes: number) {
  const limitBytes = app.memoryMb * MIB;
  if (peakBytes >= MEMORY_RAISE_AT * limitBytes) {
    const suggested = presetFor(
      MEMORY_PRESETS_MB,
      (peakBytes * 1.3) / MIB,
      1024,
    );
    return {
      direction: "raise" as const,
      current: app.memoryMb,
      suggested,
      peakBytes,
    };
  }
  // Lower only when half the limit still leaves the peak 50% headroom.
  const suggested = presetFor(MEMORY_PRESETS_MB, (peakBytes * 1.5) / MIB, 1024);
  if (suggested <= app.memoryMb / 2) {
    return {
      direction: "lower" as const,
      current: app.memoryMb,
      suggested,
      peakBytes,
    };
  }
  return null;
}

function cpuChange(app: LimitedApp, p95Cores: number) {
  if (p95Cores >= CPU_RAISE_AT * app.cpus) {
    const suggested = presetFor(CPU_PRESETS, p95Cores * 1.5, 1);
    if (suggested <= app.cpus) return null;
    return {
      direction: "raise" as const,
      current: app.cpus,
      suggested,
      p95Cores,
    };
  }
  // A CPU limit reserves nothing. Only a raised limit that is four times the need is worth a note.
  const suggested = presetFor(
    CPU_PRESETS,
    Math.max(p95Cores * 2, CPU_PRESETS[0]),
    1,
  );
  if (app.cpus > DEFAULT_APP_CPUS && suggested <= app.cpus / 4) {
    return {
      direction: "lower" as const,
      current: app.cpus,
      suggested,
      p95Cores,
    };
  }
  return null;
}

function formatCores(value: number) {
  const rounded =
    value < 0.1 ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
  return cpuPresetLabel(rounded);
}

// Compares each app's last 7 days with its memory and CPU limits.
export function adviseAppLimits(input: {
  samples: readonly MetricSample[];
  now: Date;
  apps: readonly LimitedApp[];
}): AppLimitAdvice[] {
  const since = input.now.getTime() - LIMIT_WINDOW_MS;
  const recent = input.samples.filter((sample) => sample.at.getTime() >= since);
  return input.apps.flatMap((app) => {
    const points = recent.flatMap((sample) =>
      sample.apps
        .filter((entry) => entry.appSlug === app.slug)
        .map((entry) => ({ at: sample.at.getTime(), ...entry })),
    );
    // Samples taken under an older memory limit say nothing about the current one.
    const memoryPoints = points.filter(
      (point) =>
        point.memoryLimitBytes === undefined ||
        point.memoryLimitBytes === app.memoryMb * MIB,
    );
    const spanOf = (list: readonly { at: number }[]) =>
      list.length < 2
        ? 0
        : Math.max(...list.map((point) => point.at)) -
          Math.min(...list.map((point) => point.at));

    const memory =
      spanOf(memoryPoints) >= LIMIT_MIN_SPAN_MS
        ? memoryChange(
            app,
            Math.max(...memoryPoints.map((point) => point.memoryBytes)),
          )
        : null;
    // Docker reports 100% per busy core.
    const cpu =
      spanOf(points) >= LIMIT_MIN_SPAN_MS
        ? cpuChange(
            app,
            percentile(
              points.map((point) => point.cpuPercent / 100),
              0.95,
            ),
          )
        : null;
    if (!memory && !cpu) return [];

    const parts: string[] = [];
    const shorts: string[] = [];
    if (memory) {
      parts.push(
        memory.direction === "raise"
          ? `memory peaked at ${formatBytes(memory.peakBytes)} of its ${memoryPresetLabel(memory.current)} limit: raise it to ${memoryPresetLabel(memory.suggested)}`
          : `memory peaked at ${formatBytes(memory.peakBytes)} of its ${memoryPresetLabel(memory.current)} limit: ${memoryPresetLabel(memory.suggested)} is enough`,
      );
      shorts.push(
        memory.direction === "raise"
          ? `Memory near its limit: raise to ${memoryPresetLabel(memory.suggested)}`
          : `Memory: ${memoryPresetLabel(memory.suggested)} is enough`,
      );
    }
    if (cpu) {
      parts.push(
        cpu.direction === "raise"
          ? `CPU stayed near its ${cpuPresetLabel(cpu.current)} limit: raise it to ${cpuPresetLabel(cpu.suggested)}`
          : `CPU stayed under ${formatCores(cpu.p95Cores)} of its ${cpuPresetLabel(cpu.current)}: ${cpuPresetLabel(cpu.suggested)} is enough`,
      );
      shorts.push(
        cpu.direction === "raise"
          ? `CPU near its limit: raise to ${cpuPresetLabel(cpu.suggested)}`
          : `CPU: ${cpuPresetLabel(cpu.suggested)} is enough`,
      );
    }
    return [
      {
        appId: app.id,
        memory,
        cpu,
        message: `${app.name}: ${parts.join("; ")} (last 7 days).`,
        short: shorts.join(" · "),
      },
    ];
  });
}

export interface ServerLimitAdvice {
  serverId: string;
  kind: "cpu" | "memory";
  message: string;
}

// A server shows up only when it runs near its CPU or memory over 24 h. The server page offers the upgrade.
export function adviseServerLimits(input: {
  serverId: string;
  serverName: string;
  samples: readonly MetricSample[];
  now: Date;
}): ServerLimitAdvice[] {
  const since = input.now.getTime() - ADVICE_WINDOW_MS;
  const samples = input.samples.filter(
    (sample) => sample.at.getTime() >= since,
  );
  if (samples.length < MIN_SAMPLES) return [];
  const average = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const cpu = average(samples.map((sample) => sample.cpuPercent));
  const memory = average(
    samples.map((sample) =>
      sample.memoryTotalBytes > 0
        ? (sample.memoryUsedBytes / sample.memoryTotalBytes) * 100
        : 0,
    ),
  );
  const advice: ServerLimitAdvice[] = [];
  if (cpu >= CPU_BUSY_PERCENT) {
    advice.push({
      serverId: input.serverId,
      kind: "cpu",
      message: `${input.serverName}: CPU averaged ${Math.round(cpu)}% over 24 h. It may need a larger server.`,
    });
  }
  if (memory >= MEMORY_BUSY_PERCENT) {
    advice.push({
      serverId: input.serverId,
      kind: "memory",
      message: `${input.serverName}: memory use averaged ${Math.round(memory)}% over 24 h. It may need a larger server.`,
    });
  }
  return advice;
}
