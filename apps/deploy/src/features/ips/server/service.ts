import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { IpType } from "~/features/ips/ips";
import type { DbOrTx } from "~/platform/db";
import {
  listResources,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import { defaultPtrAddress } from "~/features/ips/ips";
import { LOCATIONS } from "~/features/locations/locations";

type ServerRow = CloudResourceRow<"server">;

// Billing reads the server env, so it loads on first use.
const billing = () => import("~/features/billing/server/service");

export function usageRef(
  projectId: string,
  kind: "primary_ip" | "floating_ip",
  hetznerId: number | string,
) {
  return `${projectId}:${kind}:${hetznerId}`;
}

export async function quotePrimaryIp(
  input: { type: IpType; location: string },
  cache?: PricingCache,
) {
  return (await billing()).quotePrimaryIp(input, cache);
}

export async function quoteFloatingIp(
  input: { type: IpType; location: string },
  cache?: PricingCache,
) {
  return (await billing()).quoteFloatingIp(input, cache);
}

export async function openIpUsage(input: {
  db: DbOrTx;
  workspaceId: string;
  resourceRef: string;
  quote: Awaited<ReturnType<typeof quotePrimaryIp>>;
}) {
  const [line] = input.quote.lines;
  if (!line) throw new Error(`Quote for ${input.resourceRef} has no line.`);
  await (
    await billing()
  ).openUsage(input.db, {
    workspaceId: input.workspaceId,
    resourceRef: input.resourceRef,
    line,
  });
}

export async function closeIpUsage(
  db: DbOrTx,
  workspaceId: string,
  resourceRef: string,
) {
  await (await billing()).closeUsage(db, { workspaceId, resourceRef });
}

function serverLink(
  servers: ServerRow[],
  projectId: string,
  hetznerId: number | null,
) {
  if (hetznerId === null) return null;
  const server = servers.find(
    (entry) =>
      entry.hetznerProjectId === projectId &&
      Number(entry.hetznerId) === hetznerId,
  );
  // An IP on a server the workspace does not own shows no server.
  return server
    ? { id: server.id, name: server.name, status: server.data.status }
    : null;
}

function reverseDns(ip: string, entries: { ip: string; dnsPtr: string }[]) {
  const address = defaultPtrAddress(ip);
  return (
    entries.find((entry) => entry.ip === address)?.dnsPtr ??
    entries[0]?.dnsPtr ??
    null
  );
}

// Selling prices per type and location. A pricing failure shows no price instead of failing the page.
async function priceTable() {
  const prices = new Map<string, number>();
  try {
    const { quotePrimaryIp: primary, quoteFloatingIp: floating } =
      await billing();
    for (const location of LOCATIONS) {
      for (const type of ["ipv4", "ipv6"] as const) {
        const input = { type, location: location.code };
        const [p, f] = await Promise.allSettled([
          primary(input),
          floating(input),
        ]);
        if (p.status === "fulfilled")
          prices.set(`primary:${type}:${location.code}`, p.value.monthlyCents);
        if (f.status === "fulfilled")
          prices.set(`floating:${type}:${location.code}`, f.value.monthlyCents);
      }
    }
  } catch (error) {
    console.error("IP prices are not available", error);
  }
  return prices;
}

export async function listIpPrices() {
  const prices = await priceTable();
  return LOCATIONS.map((location) => ({
    location: location.code,
    city: location.city,
    networkZone: location.networkZone,
    primary: {
      ipv4: prices.get(`primary:ipv4:${location.code}`) ?? null,
      ipv6: prices.get(`primary:ipv6:${location.code}`) ?? null,
    },
    floating: {
      ipv4: prices.get(`floating:ipv4:${location.code}`) ?? null,
      ipv6: prices.get(`floating:ipv6:${location.code}`) ?? null,
    },
  }));
}

export async function listIps(db: DbOrTx, workspaceId: string) {
  const [primaries, floatings, servers, prices] = await Promise.all([
    listResources(db, workspaceId, "primary_ip").then(withoutManaged),
    listResources(db, workspaceId, "floating_ip"),
    listResources(db, workspaceId, "server"),
    priceTable(),
  ]);
  return {
    primary: primaries.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.data.type,
      ip: row.data.ip,
      location: row.data.location,
      server: serverLink(
        servers,
        row.hetznerProjectId,
        row.data.assignee?.id ?? null,
      ),
      reverseDns: reverseDns(row.data.ip, row.data.dnsPtr),
      autoDelete: row.data.autoDelete,
      blocked: row.data.blocked,
      monthlyCents:
        prices.get(`primary:${row.data.type}:${row.data.location}`) ?? null,
      createdAt: row.createdAt,
    })),
    floating: floatings.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.data.type,
      ip: row.data.ip,
      location: row.data.homeLocation,
      description: row.data.description,
      server: serverLink(servers, row.hetznerProjectId, row.data.serverId),
      reverseDns: reverseDns(row.data.ip, row.data.dnsPtr),
      blocked: row.data.blocked,
      monthlyCents:
        prices.get(`floating:${row.data.type}:${row.data.homeLocation}`) ??
        null,
      createdAt: row.createdAt,
    })),
    servers: servers.map((server) => ({
      id: server.id,
      name: server.name,
      status: server.data.status,
      location: server.data.location,
      hasIpv4: server.data.ipv4 !== null,
      hasIpv6: server.data.ipv6 !== null,
    })),
  };
}
