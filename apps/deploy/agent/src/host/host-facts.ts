import type { HostFacts } from "~/features/apps/host-protocol";
import {
  HOST_WATCHED_PACKAGES,
  hostFactsSchema,
} from "~/features/apps/host-protocol";
import { compareDebVersions } from "~/features/patching/deb-version";

import type { HostContext } from "./host-context";

// apt simulations read only the package lists, but still take a second or two.
export const HOST_FACTS_EVERY_MS = 60 * 60 * 1000;
// Older unattended-upgrades runs are not "recent" on the vulnerabilities page.
const UPGRADE_WINDOW_MS = 8 * 24 * 60 * 60 * 1000;
const MAX_RUNS = 10;
const MAX_RUN_PACKAGES = 40;

export const APT_HISTORY_PATH = "/var/log/apt/history.log";

export function parseOsRelease(text: string) {
  const value = (key: string) => {
    const match = new RegExp(`^${key}=(.*)$`, "m").exec(text);
    return (match?.[1] ?? "").trim().replace(/^"(.*)"$/, "$1");
  };
  return {
    osId: value("ID").slice(0, 50),
    osVersion: value("VERSION_ID").slice(0, 50),
  };
}

// `apt-get -s upgrade` prints one "Inst <package> [old] (new <origins>)" line per upgrade.
export function countSecurityUpdates(output: string) {
  return output
    .split("\n")
    .filter((line) => line.startsWith("Inst ") && line.includes("-security"))
    .length;
}

// `dpkg-query -W -f '${source:Package}\t${source:Version}\t${db:Status-Abbrev}\n'`.
// Keeps the newest installed version per watched source package, e.g. the newest kernel.
export function parseInstalledPackages(output: string) {
  const watched = new Set<string>(HOST_WATCHED_PACKAGES);
  const found: Record<string, string> = {};
  for (const line of output.split("\n")) {
    const [name = "", version = "", status = ""] = line.split("\t");
    if (!watched.has(name) || !version || !status.startsWith("ii")) continue;
    const current = found[name];
    if (!current || compareDebVersions(version, current) > 0) {
      found[name] = version;
    }
  }
  return found;
}

// "libssl3t64:amd64 (3.0.13-0ubuntu3.4, 3.0.13-0ubuntu3.5), linux-image-6.8.0-49-generic:amd64 (6.8.0-49.49, automatic)".
function parseChanges(text: string, kind: "Upgrade" | "Install") {
  const changes: { name: string; from: string | null; to: string }[] = [];
  for (const match of text.matchAll(/([^\s,(]+) \(([^)]*)\)/g)) {
    const name = (match[1] ?? "").replace(/:[a-z0-9]+$/, "");
    const parts = (match[2] ?? "").split(",").map((part) => part.trim());
    const from = kind === "Upgrade" ? (parts[0] ?? null) : null;
    const to = kind === "Upgrade" ? parts[1] : parts[0];
    if (!name || !to) continue;
    changes.push({ name: name.slice(0, 100), from, to: to.slice(0, 100) });
  }
  return changes;
}

// The runs of unattended-upgrade in apt's history log, newest first. Times in the log are local time.
export function parseUnattendedRuns(text: string, now: Date) {
  const runs: HostFacts["upgrades"] = [];
  for (const entry of text.split(/\n\s*\n/)) {
    if (!/^Commandline: .*unattended-upgrade/m.test(entry)) continue;
    const start =
      /^Start-Date: (\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/m.exec(entry);
    if (!start) continue;
    const at = new Date(`${start[1]}T${start[2]}`);
    if (
      Number.isNaN(at.getTime()) ||
      now.getTime() - at.getTime() > UPGRADE_WINDOW_MS
    ) {
      continue;
    }
    const packages = [
      ...parseChanges(/^Upgrade: (.*)$/m.exec(entry)?.[1] ?? "", "Upgrade"),
      ...parseChanges(/^Install: (.*)$/m.exec(entry)?.[1] ?? "", "Install"),
    ].slice(0, MAX_RUN_PACKAGES);
    if (packages.length === 0) continue;
    runs.push({ at: at.toISOString(), packages });
  }
  return runs.sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_RUNS);
}

// Reads the server's own system about once an hour. A failed read keeps the last good facts.
export function createHostFactsReader(
  ctx: Pick<HostContext, "run" | "files" | "now">,
) {
  let cached: { at: number; facts: HostFacts | null } | null = null;

  async function read(): Promise<HostFacts | null> {
    const now = ctx.now();
    const release = parseOsRelease(
      (await ctx.files.read("/etc/os-release")) ?? "",
    );
    if (!release.osId) return null;
    const simulation = await ctx.run("apt-get", [
      "--simulate",
      "-o",
      "Debug::NoLocking=1",
      "upgrade",
    ]);
    const installed = await ctx.run("dpkg-query", [
      "-W",
      "-f",
      "${source:Package}\\t${source:Version}\\t${db:Status-Abbrev}\\n",
    ]);
    if (simulation.code !== 0 || installed.code !== 0) return null;
    const rebootPackages = (
      (await ctx.files.read("/var/run/reboot-required.pkgs")) ?? ""
    )
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 50);
    const parsed = hostFactsSchema.safeParse({
      ...release,
      kernel: (
        (await ctx.files.read("/proc/sys/kernel/osrelease")) ?? ""
      ).trim(),
      pendingSecurityUpdates: countSecurityUpdates(simulation.stdout),
      rebootRequired:
        (await ctx.files.read("/var/run/reboot-required")) !== null,
      rebootPackages,
      packages: parseInstalledPackages(installed.stdout),
      upgrades: parseUnattendedRuns(
        (await ctx.files.read(APT_HISTORY_PATH)) ?? "",
        now,
      ),
      readAt: now.toISOString(),
    });
    return parsed.success ? parsed.data : null;
  }

  return async function current(): Promise<HostFacts | null> {
    const now = ctx.now().getTime();
    if (cached && now - cached.at < HOST_FACTS_EVERY_MS) return cached.facts;
    // A failed read also waits an hour, so a broken apt does not run on every heartbeat.
    const facts = (await read().catch(() => null)) ?? cached?.facts ?? null;
    cached = { at: now, facts };
    return facts;
  };
}
