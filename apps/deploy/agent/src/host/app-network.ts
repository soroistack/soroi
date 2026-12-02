import { z } from "zod/v4";
import { POSTGRES_CONTAINER } from "~/features/app-databases/engine/shared-postgres";
import { DOCKER_NETWORK } from "~/features/apps/engine/host-runtime";
import { nextFreeSubnet, toRange } from "~/features/networks/ip-ranges";

import type { HostContext } from "./host-context";
import { runChecked } from "../run-process";

// Each app runs on its own bridge network. Docker drops traffic between bridge networks, so an
// app cannot reach another app's containers. Caddy runs on the host and reaches every network.
export const APP_NETWORK_PREFIX = "dokkr-app-";
export const APP_NETWORK_LABEL = "dokkr.app-network";
// Docker's default pools hold about 30 bridge networks. App networks take a /24 from this range
// instead, up to 1024 per server. A subnet that Docker or a host route already uses is skipped.
export const APP_NETWORK_POOL = "172.20.0.0/14";

type Ctx = Pick<HostContext, "run" | "log">;

export function appNetworkName(slug: string) {
  return `${APP_NETWORK_PREFIX}${slug}`;
}

export function isAppNetwork(name: string) {
  return name.startsWith(APP_NETWORK_PREFIX);
}

// The app container's address. Containers started before app networks are on the shared
// "dokkr" network until their next deploy.
export function appAddressOf(
  networks: Record<string, { IPAddress?: string } | undefined> | null,
) {
  for (const [name, network] of Object.entries(networks ?? {})) {
    if (name !== DOCKER_NETWORK && !isAppNetwork(name)) continue;
    if (network?.IPAddress) return network.IPAddress;
  }
  return null;
}

const ipamSchema = z
  .array(z.object({ Subnet: z.string().optional() }))
  .nullable();

// `docker network inspect --format '{{json .IPAM.Config}}' a b`: one JSON line per network.
export function parseNetworkSubnets(output: string) {
  return output.split("\n").flatMap((line) => {
    if (!line.trim()) return [];
    const parsed = ipamSchema.safeParse(JSON.parse(line));
    if (!parsed.success || !parsed.data) return [];
    return parsed.data.flatMap((entry) =>
      entry.Subnet && toRange(entry.Subnet) ? [entry.Subnet] : [],
    );
  });
}

// `ip -json -4 route show`. A destination without a prefix is one address.
export function parseRouteDestinations(output: string) {
  const parsed = z
    .array(z.object({ dst: z.string() }))
    .safeParse(JSON.parse(output.trim() || "[]"));
  if (!parsed.success) return [];
  return parsed.data.flatMap(({ dst }) => {
    if (dst === "default") return [];
    const cidr = dst.includes("/") ? dst : `${dst}/32`;
    return toRange(cidr) ? [cidr] : [];
  });
}

// Null lets Docker pick from its default pools, which also skip host routes.
async function freeSubnet(ctx: Ctx) {
  const routes = await ctx.run("ip", ["-json", "-4", "route", "show"]);
  if (routes.code !== 0) return null;
  const ids = (
    await runChecked(ctx.run, "docker", ["network", "ls", "--quiet"])
  ).stdout
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const inspected =
    ids.length > 0
      ? await runChecked(ctx.run, "docker", [
          "network",
          "inspect",
          "--format",
          "{{json .IPAM.Config}}",
          ...ids,
        ])
      : null;
  return nextFreeSubnet(APP_NETWORK_POOL, [
    ...parseNetworkSubnets(inspected?.stdout ?? ""),
    ...parseRouteDestinations(routes.stdout),
  ]);
}

// Creates the app's network on its first deploy. Builds and deploys share one lane, so two
// deploys never pick the same subnet.
export async function ensureAppNetwork(ctx: Ctx, slug: string) {
  const name = appNetworkName(slug);
  const existing = await ctx.run("docker", ["network", "inspect", name]);
  if (existing.code === 0) return { name, created: false };
  const subnet = await freeSubnet(ctx);
  await runChecked(ctx.run, "docker", [
    "network",
    "create",
    "--driver",
    "bridge",
    ...(subnet ? ["--subnet", subnet] : []),
    "--label",
    `${APP_NETWORK_LABEL}=${slug}`,
    name,
  ]);
  return { name, created: true };
}

// Docker refuses to remove a network that Postgres is still on.
export async function removeAppNetwork(ctx: Ctx, slug: string) {
  const name = appNetworkName(slug);
  const existing = await ctx.run("docker", ["network", "inspect", name]);
  if (existing.code !== 0) return;
  await ctx.run("docker", [
    "network",
    "disconnect",
    "--force",
    name,
    POSTGRES_CONTAINER,
  ]);
  const removed = await ctx.run("docker", ["network", "rm", name]);
  if (removed.code !== 0) {
    ctx.log(`Could not remove ${name}: ${removed.stderr.trim()}`);
  }
}
