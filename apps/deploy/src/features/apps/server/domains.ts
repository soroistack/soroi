import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { App, AppDomain } from "~/features/apps/server/schema";
import {
  getResource,
  listResources,
} from "~/features/cloud-resources/server/service";
import { readZoneRecordSets } from "~/features/dns/server/service";

type ServerRow = CloudResourceRow<"server">;
type ZoneRow = CloudResourceRow<"zone">;

// Second-level labels under country TLDs that are public suffixes, e.g. example.co.uk.
const SECOND_LEVEL_SUFFIXES = new Set([
  "co",
  "com",
  "org",
  "net",
  "ac",
  "gov",
  "edu",
  "ltd",
  "plc",
]);

// The zone Orbit makes when the workspace has none for the domain: the registrable domain.
export function apexOf(domain: string) {
  const labels = domain.split(".");
  const tld = labels.at(-1) ?? "";
  const second = labels.at(-2) ?? "";
  const take =
    tld.length === 2 && SECOND_LEVEL_SUFFIXES.has(second) && labels.length >= 3
      ? 3
      : 2;
  return labels.slice(-take).join(".");
}

// "shop.example.com" in zone "example.com" is "shop". The zone's own name is "@".
export function recordNameIn(domain: string, zone: string) {
  return domain === zone ? "@" : domain.slice(0, -(zone.length + 1));
}

// Hetzner reports the server's IPv6 as its /64 network. The server answers on ::1 of it.
export function serverIpv6(network: string | null) {
  if (!network) return null;
  const base = network.split("/")[0] ?? "";
  if (base === "") return null;
  return base.endsWith("::") ? `${base}1` : base;
}

export function addressesOf(server: ServerRow) {
  return {
    ipv4: server.data.ipv4,
    ipv6: serverIpv6(server.data.ipv6),
  };
}

export async function findWorkspaceZone(
  db: DbOrTx,
  workspaceId: string,
  domain: string,
): Promise<ZoneRow | null> {
  const zones = await listResources(db, workspaceId, "zone");
  const matching = zones
    .filter(
      (zone) =>
        domain === zone.data.name || domain.endsWith(`.${zone.data.name}`),
    )
    .sort((a, b) => b.data.name.length - a.data.name.length);
  return matching[0] ?? null;
}

// The records a domain needs: A to the IPv4, AAAA to the IPv6. Each with what is there now.
export async function plannedRecords(
  db: DbOrTx,
  input: {
    zone: ZoneRow | null;
    zoneName: string;
    domain: string;
    server: ServerRow;
  },
) {
  const name = recordNameIn(input.domain, input.zoneName);
  const { ipv4, ipv6 } = addressesOf(input.server);
  const sets = input.zone
    ? ((await readZoneRecordSets(db, input.zone.id)) ?? [])
    : [];
  const wanted = [
    ...(ipv4 ? [{ name, type: "A" as const, value: ipv4 }] : []),
    ...(ipv6 ? [{ name, type: "AAAA" as const, value: ipv6 }] : []),
  ];
  const cname = sets.find((set) => set.name === name && set.type === "CNAME");
  if (cname) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `${input.domain} has a CNAME record. Delete it in Domains first, or use another domain.`,
    });
  }
  return wanted.map((record) => ({
    ...record,
    current:
      sets
        .find((set) => set.name === record.name && set.type === record.type)
        ?.records.map((entry) => entry.value) ?? [],
  }));
}

export async function assertDomainFree(db: DbOrTx, domain: string) {
  const [taken] = await db
    .select({ appId: AppDomain.appId })
    .from(AppDomain)
    .where(eq(AppDomain.domain, domain));
  if (taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `${domain} already routes to an app. Remove it there first.`,
    });
  }
}

export async function listAppDomains(db: DbOrTx, appIds: string[]) {
  if (appIds.length === 0) return [];
  return db
    .select({
      id: AppDomain.id,
      appId: AppDomain.appId,
      domain: AppDomain.domain,
      dnsMode: AppDomain.dnsMode,
      status: AppDomain.status,
      statusMessage: AppDomain.statusMessage,
      checkedAt: AppDomain.checkedAt,
      zoneResourceId: AppDomain.zoneResourceId,
      managedRecords: AppDomain.managedRecords,
      createdAt: AppDomain.createdAt,
    })
    .from(AppDomain)
    .where(inArray(AppDomain.appId, appIds));
}

export interface DnsResolver {
  resolve4: (domain: string) => Promise<string[]>;
  resolve6: (domain: string) => Promise<string[]>;
}

// Moves pending domains to active once public DNS points them at their app's server.
export async function checkPendingDomains(
  db: DbOrTx,
  input: { resolver: DnsResolver; now: Date; limit?: number },
) {
  const rows = await db
    .select({
      id: AppDomain.id,
      domain: AppDomain.domain,
      workspaceId: AppDomain.workspaceId,
      serverResourceId: App.serverResourceId,
    })
    .from(AppDomain)
    .innerJoin(App, eq(App.id, AppDomain.appId))
    .where(eq(AppDomain.status, "pending_dns"))
    .limit(input.limit ?? 200);
  let activated = 0;
  for (const row of rows) {
    if (!row.serverResourceId) continue;
    const server = await getResource(
      db,
      row.workspaceId,
      "server",
      row.serverResourceId,
    );
    if (!server) continue;
    const { ipv4, ipv6 } = addressesOf(server);
    const [v4, v6] = await Promise.all([
      input.resolver.resolve4(row.domain).catch((): string[] => []),
      input.resolver.resolve6(row.domain).catch((): string[] => []),
    ]);
    const points =
      (ipv4 !== null && v4.includes(ipv4)) ||
      (ipv6 !== null && v6.includes(ipv6));
    await db
      .update(AppDomain)
      .set(
        points
          ? { status: "active", statusMessage: null, checkedAt: input.now }
          : {
              checkedAt: input.now,
              statusMessage:
                v4.length + v6.length === 0
                  ? "The domain does not resolve yet. DNS changes can take up to a day."
                  : `The domain points to ${[...v4, ...v6].join(", ")}, not to this server.`,
            },
      )
      .where(
        and(eq(AppDomain.id, row.id), eq(AppDomain.status, "pending_dns")),
      );
    if (points) activated += 1;
  }
  return { checked: rows.length, activated };
}
