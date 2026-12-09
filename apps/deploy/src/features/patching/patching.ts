// Which patches Dokkr applies by itself, which wait for the owner's confirm, and which only the app
// can fix. Pure functions, shared by the server and the UI.
import type {
  BuildKind,
  HostFacts,
  RuntimeFact,
} from "~/features/apps/host-protocol";
import { z } from "zod/v4";
import {
  compareDebVersions,
  upstreamOf,
} from "~/features/patching/deb-version";

export const PATCH_KINDS = ["os", "runtime", "postgres", "reboot"] as const;
export type PatchKind = (typeof PATCH_KINDS)[number];
// automatic: Dokkr did it by itself. confirmed: the owner confirmed a plan.
export const PATCH_MODES = ["automatic", "confirmed"] as const;
export const PATCH_STATUSES = ["running", "applied", "failed"] as const;
export type PatchStatus = (typeof PATCH_STATUSES)[number];

// Runtimes Dokkr keeps patched in Railpack builds. The key is the mise tool name Railpack reports.
// The product is the endoflife.date name.
export const TRACKED_RUNTIMES = {
  node: { product: "nodejs", label: "Node.js" },
  bun: { product: "bun", label: "Bun" },
  php: { product: "php", label: "PHP" },
  python: { product: "python", label: "Python" },
  ruby: { product: "ruby", label: "Ruby" },
  go: { product: "go", label: "Go" },
  deno: { product: "deno", label: "Deno" },
} as const;
export type TrackedTool = keyof typeof TRACKED_RUNTIMES;
export const POSTGRES_PRODUCT = "postgresql";

export function isTrackedTool(tool: string): tool is TrackedTool {
  return Object.hasOwn(TRACKED_RUNTIMES, tool);
}

// Postgres restarts in a few seconds. A server restart takes about a minute.
export const POSTGRES_RESTART_SECONDS = 10;
// Shown as "restarts by itself at 04:00": unattended-upgrades reboots then (host-patching.ts).
export const AUTOMATIC_REBOOT_TIME = "04:00";
// A confirmed Postgres patch that did not show the new version by then failed.
export const POSTGRES_PATCH_TIMEOUT_MS = 60 * 60 * 1000;

export interface ReleaseLine {
  // "22", "8.3", "17".
  name: string;
  latest: string | null;
}

// "v2.8.4" → "2.8.4", "17.2 (Debian 17.2-1.pgdg120+1)" → "17.2". Null when it has no version.
export function parseVersion(text: string) {
  const match = /^v?(\d+(?:\.\d+){0,3})/.exec(text.trim());
  return match?.[1] ?? null;
}

export function compareVersions(a: string, b: string) {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

// The line a version belongs to: "22.12.0" is in "22", "8.3.12" in "8.3". The longest name wins.
export function releaseLineOf<T extends { name: string }>(
  lines: readonly T[],
  version: string,
) {
  let best: T | null = null;
  for (const line of lines) {
    if (version !== line.name && !version.startsWith(`${line.name}.`)) continue;
    if (!best || line.name.length > best.name.length) best = line;
  }
  return best;
}

const lineName = (version: string, depth: number) =>
  version.split(".").slice(0, depth).join(".");

// What a Railpack version request lets a rebuild move within: a major line ("22", "^22.1.0"),
// a minor line ("3.12", "~3.12.4"), or nothing ("22.12.0").
export function requestScope(requested: string | null) {
  const text = (requested ?? "").trim().replace(/^v/, "");
  const caret = /^\^(\d+)(\.\d+){0,2}$/.exec(text);
  if (caret) return caret[1] ?? null;
  const tilde = /^~(\d+\.\d+)(\.\d+)?$/.exec(text);
  if (tilde) return tilde[1] ?? null;
  const loose = /^(\d+(?:\.\d+)?)(\.(x|\*))?$/.exec(text);
  if (loose) return loose[1] ?? null;
  return null;
}

export type RuntimePatchPlan =
  | { kind: "current" }
  | { kind: "unknown" }
  | { kind: "automatic"; target: string }
  | { kind: "app"; target: string; reason: string };

// A rebuild brings the newest patch only to a Railpack build whose request is the release line
// itself: Dokkr chose the version, or the repo asks for "22". Anything else is the app's to change.
export function planRuntimePatch(
  runtime: RuntimeFact,
  buildKind: BuildKind | null,
  lines: readonly ReleaseLine[],
): RuntimePatchPlan {
  const line = releaseLineOf(lines, runtime.version);
  if (!line?.latest) return { kind: "unknown" };
  if (compareVersions(runtime.version, line.latest) >= 0) {
    return { kind: "current" };
  }
  const target = line.latest;
  const label = isTrackedTool(runtime.tool)
    ? TRACKED_RUNTIMES[runtime.tool].label
    : runtime.tool;
  if (
    buildKind === "railpack" &&
    requestScope(runtime.requested) === line.name
  ) {
    return { kind: "automatic", target };
  }
  if (buildKind === "railpack") {
    const where = runtime.source ? ` in ${runtime.source}` : "";
    return {
      kind: "app",
      target,
      reason: runtime.requested
        ? `Asks for ${label} ${runtime.requested}${where}. Set it to ${line.name} so Soroi Deploy patches it by itself.`
        : `Set the ${label} version to ${line.name} so Soroi Deploy patches it by itself.`,
    };
  }
  if (buildKind === "dockerfile") {
    return {
      kind: "app",
      target,
      reason: `The Dockerfile's base image sets ${label} ${runtime.version}. Use a tag with only the release line, then push.`,
    };
  }
  return {
    kind: "app",
    target,
    reason: `Soroi Deploy runs your pushed image as it is. Build it again in CI with ${label} ${target} or newer.`,
  };
}

// "25 Nov, 04:10 UTC". UTC, so the server render and hydration print the same text.
export function formatPatchTime(iso: string) {
  const at = new Date(iso);
  const day = at.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const time = at.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `${day}, ${time} UTC`;
}

// What the patch inventory knows about the workspace.
export interface PatchServer {
  // The cloud resource ID: server pages and plans use it.
  id: string;
  appServerId: string;
  name: string;
  host: HostFacts | null;
  appNames: string[];
}

export interface PatchPostgres {
  instanceId: string;
  appServerId: string;
  serverId: string | null;
  serverName: string;
  // "17.6", or null before Postgres reported it.
  version: string | null;
  appCount: number;
}

export interface PatchApp {
  id: string;
  name: string;
  serverName: string;
  buildKind: BuildKind | null;
  runtimes: RuntimeFact[];
}

export interface PatchEventView {
  id: string;
  kind: PatchKind;
  mode: (typeof PATCH_MODES)[number];
  status: PatchStatus;
  appId: string | null;
  appServerId: string | null;
  // e.g. "node@22.21.1", "17.7". Null for OS runs.
  target: string | null;
  summary: string;
  at: string;
  packages: { name: string; from: string | null; to: string }[];
}

export interface PatchInventory {
  servers: PatchServer[];
  postgres: PatchPostgres[];
  apps: PatchApp[];
  events: PatchEventView[];
}

export type PatchAction =
  | { type: "postgres"; instanceId: string }
  | { type: "reboot"; serverId: string };

export const FIX_STATES = [
  "patched",
  "patching",
  "ready",
  "not_affected",
  "app",
  "waiting",
  "unknown",
] as const;
export type FixState = (typeof FIX_STATES)[number];

export interface FixRow {
  state: FixState;
  subject: { type: "server" | "app"; id: string; label: string };
  text: string;
  at?: string;
  action?: PatchAction;
}

export interface CardFix {
  // ready: a patch waits for a confirm. app: only the app's code can fix it.
  // automatic: Dokkr patched it or patches it by itself. none: nothing of yours runs it.
  mode: "ready" | "app" | "automatic" | "none";
  summary: string;
  rows: FixRow[];
}

// The fields of a vulnerability card this needs.
export interface FixCard {
  watch: string;
  fix?: string;
  distro: { name: string; fix?: string }[];
}

const RUNTIME_WATCH: Record<string, { tool: string; depth: number }> = {
  "Node.js": { tool: "node", depth: 1 },
  Bun: { tool: "bun", depth: 2 },
  PHP: { tool: "php", depth: 2 },
  nginx: { tool: "nginx", depth: 2 },
};
const HOST_UPSTREAM_WATCH: Record<string, { pkg: string; label: string }> = {
  Docker: { pkg: "docker-ce", label: "Docker" },
  Caddy: { pkg: "caddy", label: "Caddy" },
};
// Products only on the servers' system: Ubuntu ships their fixes.
const HOST_WATCH = new Set(["OpenSSH", "OpenSSL", "Ubuntu 24.04"]);
// Libraries and frameworks inside the app. Dokkr never reads app code, so it cannot tell which app has them.
const APP_ONLY_WATCH = new Set([
  "React",
  "Vite",
  "TanStack",
  "Laravel",
  "Redis",
]);

const UBUNTU = "Ubuntu 24.04";

function versionsOf(fix: string | undefined) {
  return (fix ?? "")
    .split(/,\s*/)
    .map((v) => parseVersion(v))
    .filter((v): v is string => v !== null);
}

// "openssl 3.0.13-0ubuntu3.5, linux 6.8.0-49.49" → name and version pairs.
export function ubuntuPackagesOf(card: FixCard) {
  return card.distro
    .filter((d) => d.name === UBUNTU && d.fix)
    .flatMap((d) => (d.fix ?? "").split(/,\s*/))
    .flatMap((entry) => {
      const [name, version] = entry.trim().split(/\s+/);
      return name && version ? [{ name, version }] : [];
    });
}

type LineFix =
  | { kind: "fixed"; target: string }
  | { kind: "newer" }
  | { kind: "none" };

// The fixed version on the same line as `version`. "newer": the version's line is past every fixed line.
function fixOnLine(version: string, fixes: string[], depth: number): LineFix {
  const line = lineName(version, depth);
  const same = fixes.filter((f) => lineName(f, depth) === line);
  if (same.length > 0) {
    const target = same.reduce((a, b) => (compareVersions(a, b) >= 0 ? a : b));
    return { kind: "fixed", target };
  }
  const higher = fixes.every(
    (f) => compareVersions(line, lineName(f, depth)) > 0,
  );
  return fixes.length > 0 && higher ? { kind: "newer" } : { kind: "none" };
}

function appliedEvent(
  events: PatchEventView[],
  match: (event: PatchEventView) => boolean,
) {
  return events
    .filter((event) => event.status === "applied" && match(event))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
}

function appRows(
  card: FixCard,
  spec: { tool: string; depth: number },
  inventory: PatchInventory,
): FixRow[] {
  const fixes = versionsOf(card.fix);
  const rows: FixRow[] = [];
  for (const app of inventory.apps) {
    const runtime = app.runtimes.find((r) => r.tool === spec.tool);
    if (!runtime) continue;
    const subject = { type: "app" as const, id: app.id, label: app.name };
    const label = card.watch;
    const line = fixOnLine(runtime.version, fixes, spec.depth);
    if (line.kind === "newer") {
      rows.push({
        state: "not_affected",
        subject,
        text: `Runs ${label} ${runtime.version}, newer than the fixed lines`,
      });
      continue;
    }
    if (line.kind === "none") {
      rows.push({
        state: fixes.length ? "app" : "waiting",
        subject,
        text: fixes.length
          ? `Runs ${label} ${runtime.version}, which gets no fix. Move the app to a newer ${label} line`
          : `Runs ${label} ${runtime.version}. No fixed release yet`,
      });
      continue;
    }
    const events = inventory.events.filter(
      (e) => e.kind === "runtime" && e.appId === app.id,
    );
    if (compareVersions(runtime.version, line.target) >= 0) {
      const patched = appliedEvent(
        events,
        (e) =>
          e.target !== null &&
          e.target.startsWith(`${spec.tool}@`) &&
          compareVersions(e.target.slice(spec.tool.length + 1), line.target) >=
            0,
      );
      rows.push(
        patched
          ? {
              state: "patched",
              subject,
              text: `Patched automatically on ${app.serverName}: ${label} ${runtime.version}`,
              at: patched.at,
            }
          : {
              state: "not_affected",
              subject,
              text: `Runs ${label} ${runtime.version}`,
            },
      );
      continue;
    }
    const running = events.find((e) => e.status === "running");
    if (running) {
      rows.push({
        state: "patching",
        subject,
        text: `Soroi Deploy is building ${app.name} again with the newest ${label} patch`,
      });
      continue;
    }
    const plan = planRuntimePatch(runtime, app.buildKind, [
      { name: lineName(runtime.version, spec.depth), latest: line.target },
    ]);
    const tried = events.some(
      (e) =>
        e.target === `${spec.tool}@${line.target}` && e.status !== "running",
    );
    if (plan.kind === "automatic" && !tried) {
      rows.push({
        state: "patching",
        subject,
        text: `Runs ${label} ${runtime.version}. Soroi Deploy builds it again with ${line.target} within the hour, with no downtime`,
      });
      continue;
    }
    rows.push({
      state: "app",
      subject,
      text:
        plan.kind === "automatic"
          ? `The automatic build did not bring ${label} ${line.target}. Open its deploy log`
          : `Runs ${label} ${runtime.version}. ${plan.kind === "app" ? plan.reason : `Upgrade to ${line.target} or newer.`}`,
    });
  }
  return rows;
}

function postgresRows(card: FixCard, inventory: PatchInventory): FixRow[] {
  const fixes = versionsOf(card.fix);
  return inventory.postgres.map((pg): FixRow => {
    const subject = {
      type: "server" as const,
      id: pg.serverId ?? pg.appServerId,
      label: pg.serverName,
    };
    if (!pg.version) {
      return {
        state: "unknown",
        subject,
        text: "Postgres has not reported its version yet",
      };
    }
    const line = fixOnLine(pg.version, fixes, 1);
    if (line.kind !== "fixed") {
      return line.kind === "newer"
        ? {
            state: "not_affected",
            subject,
            text: `Runs Postgres ${pg.version}, newer than the fixed lines`,
          }
        : {
            state: fixes.length ? "app" : "waiting",
            subject,
            text: fixes.length
              ? `Runs Postgres ${pg.version}, which gets no fix. A new major version needs a new server`
              : `Runs Postgres ${pg.version}. No fixed release yet`,
          };
    }
    const events = inventory.events.filter(
      (e) => e.kind === "postgres" && e.appServerId === pg.appServerId,
    );
    if (compareVersions(pg.version, line.target) >= 0) {
      const patched = appliedEvent(events, () => true);
      return patched
        ? {
            state: "patched",
            subject,
            text: `Patched on ${pg.serverName}: Postgres ${pg.version}`,
            at: patched.at,
          }
        : {
            state: "not_affected",
            subject,
            text: `Runs Postgres ${pg.version}`,
          };
    }
    if (events.some((e) => e.status === "running")) {
      return {
        state: "patching",
        subject,
        text: `Postgres restarts on the patched image`,
      };
    }
    return postgresReady(pg, null);
  });
}

// target: the newest release of the major. Null on a vulnerability card, which knows only the fixed version.
export function postgresReady(
  pg: PatchPostgres,
  target: string | null,
): FixRow {
  const apps =
    pg.appCount === 1
      ? "1 app"
      : `${pg.appCount === 0 ? "no" : pg.appCount} apps`;
  return {
    state: "ready",
    subject: {
      type: "server",
      id: pg.serverId ?? pg.appServerId,
      label: pg.serverName,
    },
    text: `${target ? `Postgres ${pg.version ?? ""} → ${target}` : `Runs Postgres ${pg.version ?? ""}. The update goes to the newest release of its major version`}. Restarts Postgres on ${pg.serverName}, about ${POSTGRES_RESTART_SECONDS} s of downtime for ${apps}`,
    action: { type: "postgres", instanceId: pg.instanceId },
  };
}

// What a restart loads, in plain words: the newest installed kernel next to the running one,
// then the other packages once each. Null when the server named none.
export function rebootUpdates(
  host: Pick<HostFacts, "kernel" | "rebootPackages">,
): string | null {
  const names = [...new Set(host.rebootPackages)];
  const kernel = names
    .map((name) => /^linux-image-(.+?)(?:-generic)?$/.exec(name)?.[1])
    .filter((version): version is string => version !== undefined)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .at(-1);
  const others = names.filter(
    (name) => !name.startsWith("linux-image-") && name !== "linux-base",
  );
  const parts: string[] = [];
  if (kernel) {
    const running = host.kernel.replace(/-generic$/, "");
    parts.push(
      `the new Linux kernel ${kernel}${running && running !== kernel ? ` (runs ${running} now)` : ""}`,
    );
  }
  if (others.length > 0) parts.push(`the updated ${others.join(", ")}`);
  return parts.length > 0 ? parts.join(" and ") : null;
}

export function rebootReady(server: PatchServer): FixRow {
  const count = server.appNames.length;
  const what = server.host ? rebootUpdates(server.host) : null;
  const downtime =
    count === 0
      ? "about 1 min"
      : `about 1 min of downtime for ${count === 1 ? "1 app" : `${count} apps`}`;
  return {
    state: "ready",
    subject: { type: "server", id: server.id, label: server.name },
    text: `${what ? `Loads ${what}` : "Installed updates need a restart"}. Restarts ${server.name}, ${downtime}. Otherwise it restarts by itself at ${AUTOMATIC_REBOOT_TIME} UTC`,
    action: { type: "reboot", serverId: server.id },
  };
}

// An OS run that installed exactly this version of a package.
function osRunWith(
  inventory: PatchInventory,
  server: PatchServer,
  version: string,
) {
  return appliedEvent(
    inventory.events,
    (e) =>
      e.kind === "os" &&
      e.appServerId === server.appServerId &&
      e.packages.some((p) => p.to === version),
  );
}

// "6.8.0-48-generic" (uname -r) and "6.8.0-49.49" (package) → "6.8.0-48" and "6.8.0-49".
const kernelAbi = (text: string) =>
  /^(\d+\.\d+\.\d+-\d+)/.exec(text)?.[1] ?? null;

function hostRow(
  server: PatchServer,
  name: string,
  fixVersion: string,
  inventory: PatchInventory,
): FixRow | null {
  const subject = {
    type: "server" as const,
    id: server.id,
    label: server.name,
  };
  const host = server.host;
  if (!host) return null;
  const installed = host.packages[name];
  if (!installed) return null;
  if (name === "linux") {
    const running = kernelAbi(host.kernel);
    const fixed = kernelAbi(fixVersion);
    if (running && fixed && compareDebVersions(running, fixed) >= 0) {
      return {
        state: "not_affected",
        subject,
        text: `Runs kernel ${host.kernel}`,
      };
    }
    if (compareDebVersions(installed, fixVersion) >= 0) {
      return {
        ...rebootReady(server),
        text: `The fixed kernel is installed. ${rebootReady(server).text}`,
      };
    }
  } else if (compareDebVersions(installed, fixVersion) >= 0) {
    const run = osRunWith(inventory, server, installed);
    return run
      ? {
          state: "patched",
          subject,
          text: `Patched automatically on ${server.name}: ${name} ${installed}`,
          at: run.at,
        }
      : { state: "not_affected", subject, text: `Has ${name} ${installed}` };
  }
  return {
    state: "patching",
    subject,
    text: `Has ${name} ${installed}. ${fixVersion} installs by itself with the daily security updates`,
  };
}

function hostDebRows(
  packages: { name: string; version: string }[],
  inventory: PatchInventory,
): FixRow[] {
  const rows: FixRow[] = [];
  for (const server of inventory.servers) {
    if (!server.host) {
      rows.push(notReported(server));
      continue;
    }
    const found = packages
      .map((p) => hostRow(server, p.name, p.version, inventory))
      .filter((row): row is FixRow => row !== null);
    if (found.length === 0) {
      rows.push({
        state: "not_affected",
        subject: { type: "server", id: server.id, label: server.name },
        text: `Does not have ${packages.map((p) => p.name).join(", ")}`,
      });
      continue;
    }
    rows.push(
      found.reduce((worst, row) => (rank(row) > rank(worst) ? row : worst)),
    );
  }
  return rows;
}

function notReported(server: PatchServer): FixRow {
  return {
    state: "unknown",
    subject: { type: "server", id: server.id, label: server.name },
    text: "Has not reported its packages yet. Its agent updates itself soon",
  };
}

function hostUpstreamRows(
  card: FixCard,
  spec: { pkg: string; label: string },
  inventory: PatchInventory,
): FixRow[] {
  const fixes = versionsOf(card.fix);
  return inventory.servers.flatMap((server): FixRow[] => {
    if (!server.host) return [notReported(server)];
    const subject = {
      type: "server" as const,
      id: server.id,
      label: server.name,
    };
    const installed = server.host.packages[spec.pkg];
    if (!installed) return [];
    const version = upstreamOf(installed);
    const line = fixOnLine(version, fixes, 1);
    if (line.kind === "newer") {
      return [
        {
          state: "not_affected",
          subject,
          text: `Runs ${spec.label} ${version}`,
        },
      ];
    }
    if (line.kind === "none") {
      return [
        {
          state: "waiting",
          subject,
          text: fixes.length
            ? `Runs ${spec.label} ${version}. The fix is only in another major version. Soroi Deploy keeps this one, and its fix installs by itself when it ships`
            : `Runs ${spec.label} ${version}. No fixed release yet`,
        },
      ];
    }
    if (compareVersions(version, line.target) >= 0) {
      const run = osRunWith(inventory, server, installed);
      return [
        run
          ? {
              state: "patched",
              subject,
              text: `Patched automatically on ${server.name}: ${spec.label} ${version}`,
              at: run.at,
            }
          : {
              state: "not_affected",
              subject,
              text: `Runs ${spec.label} ${version}`,
            },
      ];
    }
    return [
      {
        state: "patching",
        subject,
        text: `Runs ${spec.label} ${version}. ${line.target} installs by itself with the daily updates`,
      },
    ];
  });
}

const RANK: Record<FixState, number> = {
  not_affected: 0,
  patched: 1,
  unknown: 2,
  waiting: 3,
  patching: 4,
  app: 5,
  ready: 6,
};
const rank = (row: FixRow) => RANK[row.state];

function modeOf(rows: FixRow[]): CardFix["mode"] {
  if (rows.some((row) => row.state === "ready")) return "ready";
  if (rows.some((row) => row.state === "app")) return "app";
  if (rows.length > 0) return "automatic";
  return "none";
}

const SUMMARIES: Record<CardFix["mode"], string> = {
  ready: "Patch ready. Confirm it below.",
  app: "Fix in your app. Soroi Deploy does not change your app's code.",
  automatic: "Soroi Deploy patches this by itself.",
  none: "Nothing on your servers runs it.",
};

// The fix status of one vulnerability card for the workspace's servers and apps.
export function cardFix(card: FixCard, inventory: PatchInventory): CardFix {
  if (APP_ONLY_WATCH.has(card.watch)) {
    return {
      mode: "app",
      summary:
        "Fix in your app. It is a library in your app's code, and Soroi Deploy does not read your code. Check each app's dependencies.",
      rows: [],
    };
  }
  if (card.watch === "Arch") {
    return {
      mode: "none",
      summary: "Soroi Deploy servers run Ubuntu, not Arch.",
      rows: [],
    };
  }
  const rows: FixRow[] = [];
  const runtime = RUNTIME_WATCH[card.watch];
  if (runtime) rows.push(...appRows(card, runtime, inventory));
  const upstream = HOST_UPSTREAM_WATCH[card.watch];
  if (upstream) rows.push(...hostUpstreamRows(card, upstream, inventory));
  if (card.watch === "PostgreSQL") rows.push(...postgresRows(card, inventory));
  const packages = ubuntuPackagesOf(card);
  if (packages.length > 0) {
    rows.push(...hostDebRows(packages, inventory));
  } else if (HOST_WATCH.has(card.watch)) {
    rows.push(
      ...inventory.servers.map((server): FixRow => ({
        state: "waiting",
        subject: { type: "server", id: server.id, label: server.name },
        text: "Ubuntu has not shipped the fix yet. It installs by itself when it does",
      })),
    );
  }
  const sorted = [...rows].sort((a, b) => rank(b) - rank(a));
  const mode = modeOf(sorted);
  return { mode, summary: SUMMARIES[mode], rows: sorted };
}

// Patches waiting for a confirm, whatever the vulnerability feeds say: Postgres behind its newest
// minor release, and servers whose installed updates need a restart.
export function readyPatches(
  inventory: PatchInventory,
  postgresLines: readonly ReleaseLine[],
): FixRow[] {
  const rows: FixRow[] = [];
  for (const pg of inventory.postgres) {
    if (!pg.version) continue;
    const latest = releaseLineOf(postgresLines, pg.version)?.latest;
    if (!latest || compareVersions(pg.version, latest) >= 0) continue;
    const running = inventory.events.some(
      (e) =>
        e.kind === "postgres" &&
        e.appServerId === pg.appServerId &&
        e.status === "running",
    );
    if (!running) rows.push(postgresReady(pg, latest));
  }
  for (const server of inventory.servers) {
    if (server.host?.rebootRequired) rows.push(rebootReady(server));
  }
  return rows;
}

export const postgresPatchInput = z.object({ instanceId: z.uuid() });
export const rebootPatchInput = z.object({ serverId: z.uuid() });

export const PATCH_OPERATIONS = ["patch.postgres", "patch.reboot"] as const;

export const planPatchInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("patch.postgres"),
    input: postgresPatchInput,
  }),
  z.object({ operation: z.literal("patch.reboot"), input: rebootPatchInput }),
]);
