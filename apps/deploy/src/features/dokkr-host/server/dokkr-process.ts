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

export async function readDokkrProcess() {
  return {
    ipv4s: hostIpv4s(),
    build: await runningBuild(),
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
