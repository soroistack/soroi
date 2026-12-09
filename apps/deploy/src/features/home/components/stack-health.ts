import type { AppStateInput } from "~/features/apps/components/app-status";
import {
  isAppOffline,
  isDeploymentActive,
} from "~/features/apps/components/app-status";
import { DISK_WARNING_PERCENT } from "~/features/servers/disk-usage";

export type AppCardState =
  | "live"
  | "deploying"
  | "deployFailed"
  | "failed"
  | "idle";

// Deploys show first. A failed deploy keeps the app live when an older version still runs,
// so it is down only when nothing runs or visitors cannot reach it.
export function appCardState(app: AppStateInput): AppCardState {
  const last = app.lastDeployment?.status;
  if (last && isDeploymentActive(last)) return "deploying";
  if (app.status === "failed" || isAppOffline(app)) return "failed";
  if (app.status === "live") {
    return last === "failed" ? "deployFailed" : "live";
  }
  return "idle";
}

export const BUSY_PERCENT = 50;
export const HOT_PERCENT = 75;
export const MAXED_PERCENT = 90;
export const MEMORY_PRESSURE_PERCENT = 80;

// Load colors blend the theme tokens: ion when calm, toward flare from 50 %, toward danger from 75 %.
export function loadColor(percent: number | null): string {
  if (percent === null) return "var(--color-fg-subtle)";
  const mix = (from: string, to: string, share: number) =>
    `color-mix(in oklch, var(--color-${to}) ${Math.round(Math.min(1, Math.max(0, share)) * 100)}%, var(--color-${from}))`;
  if (percent < BUSY_PERCENT) return "var(--color-ion)";
  if (percent < HOT_PERCENT) {
    return mix(
      "ion",
      "flare",
      (percent - BUSY_PERCENT) / (HOT_PERCENT - BUSY_PERCENT),
    );
  }
  if (percent < MAXED_PERCENT) {
    return mix(
      "flare",
      "danger",
      (percent - HOT_PERCENT) / (MAXED_PERCENT - HOT_PERCENT),
    );
  }
  return "var(--color-danger)";
}

export function loadWord(percent: number): string {
  if (percent < BUSY_PERCENT) return "Calm";
  if (percent < HOT_PERCENT) return "Busy";
  if (percent < MAXED_PERCENT) return "Hot";
  return "Maxed out";
}

export interface LoadReading {
  cpu: number;
  memory: number | null;
  disk: number | null;
}

// CPU decides how a server is doing. Memory and disk count only when they run low:
// a disk at 70 % is normal, a CPU at 70 % is not.
export function serverPressure(load: LoadReading) {
  const parts = [
    { key: "CPU" as const, value: load.cpu },
    {
      key: "Memory" as const,
      value:
        load.memory !== null && load.memory >= MEMORY_PRESSURE_PERCENT
          ? load.memory
          : 0,
    },
    {
      key: "Disk" as const,
      value:
        load.disk !== null && load.disk >= DISK_WARNING_PERCENT ? load.disk : 0,
    },
  ];
  return parts.reduce((worst, part) =>
    part.value > worst.value ? part : worst,
  );
}

export type StackHealthTone = "ok" | "busy" | "changing" | "down";

interface HealthInput {
  servers: readonly {
    name: string;
    // Null when the server runs. Else its status label, e.g. "Starting".
    notRunning: string | null;
    load: LoadReading | null;
  }[];
  apps: readonly { name: string; state: AppCardState }[];
}

function names(list: readonly { name: string }[]) {
  return list.map((entry) => entry.name).join(", ");
}

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

// One sentence for "is everything fine?". Down apps come first, then failed deploys,
// then servers that do not run, then the busiest server, then deploys.
export function stackHealth({ servers, apps }: HealthInput): {
  tone: StackHealthTone;
  headline: string;
  detail: string;
} {
  const live = apps.filter(
    (app) => app.state === "live" || app.state === "deployFailed",
  ).length;
  const failed = apps.filter((app) => app.state === "failed");
  const deployFailed = apps.filter((app) => app.state === "deployFailed");
  const deploying = apps.filter((app) => app.state === "deploying");
  const deployNote = deploying.length ? ` Deploying ${names(deploying)}.` : "";
  const deployFailedNote = deployFailed.length
    ? ` Last deploy failed for ${names(deployFailed)}.`
    : "";

  if (failed.length > 0) {
    return {
      tone: "down",
      headline: `${names(failed)} ${failed.length === 1 ? "is" : "are"} down`,
      detail: `${plural(live, "other app")} live.${deployFailedNote}${deployNote}`,
    };
  }
  if (deployFailed.length > 0) {
    return {
      tone: "down",
      headline: `Last deploy failed for ${names(deployFailed)}`,
      detail: `Visitors still get the previous version.${deployNote}`,
    };
  }
  const stopped = servers.find((server) => server.notRunning !== null);
  if (stopped?.notRunning) {
    return {
      tone: "changing",
      headline: `${stopped.name} is ${stopped.notRunning.toLowerCase()}`,
      detail: `${plural(live, "app")} live.${deployNote}`,
    };
  }
  const busiest = servers
    .flatMap((server) =>
      server.load
        ? [{ name: server.name, pressure: serverPressure(server.load) }]
        : [],
    )
    .sort((a, b) => b.pressure.value - a.pressure.value)[0];
  if (busiest && busiest.pressure.value >= BUSY_PERCENT) {
    return {
      tone: busiest.pressure.value >= MAXED_PERCENT ? "down" : "busy",
      headline: `${busiest.name} is ${loadWord(busiest.pressure.value).toLowerCase()}`,
      detail: `${busiest.pressure.key} at ${Math.round(busiest.pressure.value)}%.${deployNote} ${plural(live, "app")} live.`,
    };
  }
  if (deploying.length > 0) {
    return {
      tone: "changing",
      headline: `Deploying ${names(deploying)}`,
      detail: `${plural(live, "app")} live. Servers are calm.`,
    };
  }
  return {
    tone: "ok",
    headline:
      apps.length === 0
        ? "Servers are ready"
        : `All ${plural(live, "app")} live`,
    detail:
      servers.length === 1
        ? "The server is calm."
        : `${servers.length} servers, all calm.`,
  };
}
