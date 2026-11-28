import { readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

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

// Every IPv4 address of this host. Docker bridges are in the list too, but no server has them as its address.
function hostIpv4s() {
  return Object.values(os.networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter((entry) => entry.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address);
}

// ops/mvp/deploy.sh appends "<UTC time> <commit>" after each deploy that passed its health check.
export function parseDeployHistory(text: string, keep = 100) {
  return text
    .split("\n")
    .map((line) => line.trim().split(" "))
    .flatMap(([at, commit]) => {
      const time = at ? Date.parse(at) : Number.NaN;
      return commit && !Number.isNaN(time)
        ? [{ at: new Date(time), commit }]
        : [];
    })
    .slice(-keep);
}

async function deployHistory(build: Awaited<ReturnType<typeof runningBuild>>) {
  const text = await readFile(
    path.join(process.cwd(), "deploy-history.log"),
    "utf8",
  ).catch(() => "");
  const deploys = parseDeployHistory(text);
  // The running build counts as a deploy until the history file has it.
  return build && !deploys.some((deploy) => deploy.commit === build.commit)
    ? [...deploys, { at: build.deployedAt, commit: build.commit }]
    : deploys;
}

export async function readDokkrProcess() {
  const build = await runningBuild();
  return {
    ipv4s: hostIpv4s(),
    build,
    deploys: await deployHistory(build),
    memoryBytes: process.memoryUsage().rss,
  };
}

// The server Dokkr runs on: the one whose public IPv4 is an address of this host.
export function dokkrServerIdOf(
  servers: readonly { id: string; data: { ipv4: string | null } }[],
  ipv4s: readonly string[],
) {
  return (
    servers.find(
      (server) => server.data.ipv4 !== null && ipv4s.includes(server.data.ipv4),
    )?.id ?? null
  );
}
