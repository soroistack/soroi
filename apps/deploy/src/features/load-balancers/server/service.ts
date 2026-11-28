import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  getResource,
  listResources,
} from "~/features/cloud-resources/server/service";
import {
  LOAD_BALANCER_TYPES,
  targetHealth,
} from "~/features/load-balancers/load-balancers";
import { LOCATIONS } from "~/features/locations/locations";

type LoadBalancerRow = CloudResourceRow<"load_balancer">;

// Billing reads the server env, so it loads on first use.
const billing = () => import("~/features/billing/server/service");

export function usageRef(projectId: string, hetznerId: number | string) {
  return `${projectId}:load_balancer:${hetznerId}`;
}

export function loadBalancerNotFound() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Load balancer not found.",
  });
}

export async function getOwnedLoadBalancer(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await getResource(db, workspaceId, "load_balancer", id);
  if (!row) throw loadBalancerNotFound();
  return row;
}

export async function quoteLoadBalancer(
  input: { type: string; location: string },
  cache?: PricingCache,
) {
  return (await billing()).quoteLoadBalancer(input, cache);
}

type Quote = Awaited<ReturnType<typeof quoteLoadBalancer>>;

function firstLine(quote: Quote, ref: string) {
  const [line] = quote.lines;
  if (!line) throw new Error(`Quote for ${ref} has no line.`);
  return line;
}

export async function openLoadBalancerUsage(
  db: DbOrTx,
  input: { workspaceId: string; resourceRef: string; quote: Quote },
) {
  await (
    await billing()
  ).openUsage(db, {
    workspaceId: input.workspaceId,
    resourceRef: input.resourceRef,
    line: firstLine(input.quote, input.resourceRef),
  });
}

export async function changeLoadBalancerUsage(
  db: DbOrTx,
  input: { workspaceId: string; resourceRef: string; quote: Quote },
) {
  await (
    await billing()
  ).changeUsage(db, {
    workspaceId: input.workspaceId,
    resourceRef: input.resourceRef,
    line: firstLine(input.quote, input.resourceRef),
  });
}

export async function closeLoadBalancerUsage(
  db: DbOrTx,
  workspaceId: string,
  resourceRef: string,
) {
  await (await billing()).closeUsage(db, { workspaceId, resourceRef });
}

// Selling prices per type and location. A pricing failure shows no price instead of failing the page.
export async function listLoadBalancerPrices(cache?: PricingCache) {
  const prices = new Map<string, number>();
  try {
    const { quoteLoadBalancer: quote } = await billing();
    for (const location of LOCATIONS) {
      for (const type of LOAD_BALANCER_TYPES) {
        try {
          const result = await quote(
            { type: type.name, location: location.code },
            cache,
          );
          prices.set(`${type.name}:${location.code}`, result.monthlyCents);
        } catch {
          // No price means the type is not sold there.
        }
      }
    }
  } catch (error) {
    console.error("Load balancer prices are not available", error);
  }
  return LOAD_BALANCER_TYPES.map((type) => ({
    ...type,
    prices: LOCATIONS.map((location) => ({
      location: location.code,
      city: location.city,
      monthlyCents: prices.get(`${type.name}:${location.code}`) ?? null,
    })),
  }));
}

function serverTargets(row: LoadBalancerRow) {
  return row.data.targets.flatMap((target) =>
    target.type === "server" ? [target] : [],
  );
}

function summarize(row: LoadBalancerRow) {
  const targets = serverTargets(row);
  return {
    id: row.id,
    name: row.name,
    type: row.data.type,
    location: row.data.location,
    ipv4: row.data.ipv4,
    ipv6: row.data.ipv6,
    algorithm: row.data.algorithm,
    serviceCount: row.data.services.length,
    targetCount: targets.length,
    healthyTargets: targets.filter(
      (target) => targetHealth(target.health) === "healthy",
    ).length,
    createdAt: row.createdAt,
  };
}

export async function listLoadBalancers(db: DbOrTx, workspaceId: string) {
  const rows = await listResources(db, workspaceId, "load_balancer");
  return rows.map(summarize);
}

// One load balancer with its targets, services, and what the editors can pick from.
export async function getLoadBalancerDetail(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await getResource(db, workspaceId, "load_balancer", id);
  if (!row) return null;
  const [servers, certificates, networks] = await Promise.all([
    listResources(db, workspaceId, "server"),
    listResources(db, workspaceId, "certificate"),
    listResources(db, workspaceId, "network"),
  ]);
  const sameProject = <T extends { hetznerProjectId: string }>(items: T[]) =>
    items.filter((item) => item.hetznerProjectId === row.hetznerProjectId);
  const ownServers = sameProject(servers);
  const ownCertificates = sameProject(certificates);
  const networkIds = new Set(
    row.data.privateNetworks.map((net) => net.networkId),
  );
  const targetIds = new Set(
    serverTargets(row).map((target) => target.serverId),
  );

  return {
    ...summarize(row),
    includedTrafficBytes: row.data.includedTrafficBytes,
    outgoingTrafficBytes: row.data.outgoingTrafficBytes,
    networks: sameProject(networks)
      .filter((network) => networkIds.has(Number(network.hetznerId)))
      .map((network) => ({
        id: network.id,
        name: network.name,
        ip:
          row.data.privateNetworks.find(
            (net) => net.networkId === Number(network.hetznerId),
          )?.ip ?? null,
      })),
    targets: serverTargets(row).map((target) => {
      const server = ownServers.find(
        (entry) => Number(entry.hetznerId) === target.serverId,
      );
      return {
        // A server of another workspace shows no name or link.
        server: server
          ? { id: server.id, name: server.name, status: server.data.status }
          : null,
        usePrivateIp: target.usePrivateIp,
        health: targetHealth(target.health),
        ports: target.health.map((entry) => ({
          listenPort: entry.listenPort,
          status: entry.status,
        })),
      };
    }),
    services: row.data.services.map((service) => ({
      protocol: service.protocol,
      listenPort: service.listenPort,
      destinationPort: service.destinationPort,
      proxyprotocol: service.proxyprotocol,
      healthCheck: service.healthCheck,
      stickySessions: service.http?.stickySessions ?? false,
      cookieName: service.http?.cookieName ?? "HCLBSTICKY",
      cookieLifetimeSeconds: service.http?.cookieLifetimeSeconds ?? 300,
      redirectHttp: service.http?.redirectHttp ?? false,
      certificates: (service.http?.certificateIds ?? []).map((hetznerId) => {
        const certificate = ownCertificates.find(
          (entry) => Number(entry.hetznerId) === hetznerId,
        );
        return certificate
          ? { id: certificate.id, name: certificate.name }
          : { id: null, name: `#${hetznerId}` };
      }),
    })),
    candidates: ownServers
      .filter((server) => !targetIds.has(Number(server.hetznerId)))
      .map((server) => ({
        id: server.id,
        name: server.name,
        location: server.data.location,
        sharesNetwork: server.data.privateNetworks.some((net) =>
          networkIds.has(net.networkId),
        ),
      })),
    certificateOptions: ownCertificates.map((certificate) => ({
      id: certificate.id,
      name: certificate.name,
      domainNames: certificate.data.domainNames,
    })),
  };
}
