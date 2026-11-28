import type {
  CloudClient,
  CloudRequestBody,
  CloudResponse,
} from "~/providers/hetzner/client";
import { toAction } from "~/providers/hetzner/actions";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawLoadBalancer =
  CloudResponse<"/load_balancers">["load_balancers"][number];
type RawService = RawLoadBalancer["services"][number];
type RawTarget = RawLoadBalancer["targets"][number];
type RawHealth = {
  listen_port: number;
  status: "healthy" | "unhealthy" | "unknown";
}[];

export type LoadBalancerAlgorithm = RawLoadBalancer["algorithm"]["type"];
export type LoadBalancerProtocol = RawService["protocol"];
export type TargetHealthStatus = RawHealth[number]["status"];

export interface TargetHealth {
  listenPort: number;
  status: TargetHealthStatus;
}

export interface LoadBalancerHealthCheck {
  protocol: "tcp" | "http";
  port: number;
  intervalSeconds: number;
  timeoutSeconds: number;
  retries: number;
  http: {
    domain: string | null;
    path: string;
    response: string | null;
    statusCodes: string[];
    tls: boolean;
  } | null;
}

export interface LoadBalancerService {
  protocol: LoadBalancerProtocol;
  listenPort: number;
  destinationPort: number;
  proxyprotocol: boolean;
  healthCheck: LoadBalancerHealthCheck;
  // Null for TCP services.
  http: {
    stickySessions: boolean;
    cookieName: string;
    cookieLifetimeSeconds: number;
    // Hetzner certificate IDs. Only HTTPS services have certificates.
    certificateIds: number[];
    redirectHttp: boolean;
  } | null;
}

export type LoadBalancerTarget =
  | {
      type: "server";
      serverId: number;
      usePrivateIp: boolean;
      health: TargetHealth[];
    }
  | {
      type: "label_selector";
      selector: string;
      servers: { serverId: number; health: TargetHealth[] }[];
    }
  | { type: "ip"; ip: string; health: TargetHealth[] };

export interface LoadBalancer {
  id: number;
  name: string;
  type: string;
  location: string;
  ipv4: string | null;
  ipv6: string | null;
  publicInterfaceEnabled: boolean;
  privateNetworks: { networkId: number; ip: string }[];
  algorithm: LoadBalancerAlgorithm;
  services: LoadBalancerService[];
  targets: LoadBalancerTarget[];
  outgoingTrafficBytes: number | null;
  includedTrafficBytes: number;
  labels: Record<string, string>;
  protection: { delete: boolean };
  createdAt: string;
}

function toHealth(raw: RawHealth): TargetHealth[] {
  return raw.map((entry) => ({
    listenPort: entry.listen_port,
    status: entry.status,
  }));
}

function toService(raw: RawService): LoadBalancerService {
  const check = raw.health_check;
  const http = "http" in raw ? raw.http : null;
  return {
    protocol: raw.protocol,
    listenPort: raw.listen_port,
    destinationPort: raw.destination_port,
    proxyprotocol: raw.proxyprotocol,
    healthCheck: {
      protocol: check.protocol,
      port: check.port,
      intervalSeconds: check.interval,
      timeoutSeconds: check.timeout,
      retries: check.retries,
      http: check.http
        ? {
            domain: check.http.domain,
            path: check.http.path,
            response: check.http.response ?? null,
            statusCodes: check.http.status_codes,
            tls: check.http.tls ?? false,
          }
        : null,
    },
    http: http
      ? {
          stickySessions: http.sticky_sessions,
          cookieName: http.cookie_name,
          cookieLifetimeSeconds: http.cookie_lifetime,
          certificateIds:
            "certificates" in http && Array.isArray(http.certificates)
              ? http.certificates.filter(
                  (id): id is number => typeof id === "number",
                )
              : [],
          redirectHttp: "redirect_http" in http && http.redirect_http === true,
        }
      : null,
  };
}

function toTarget(target: RawTarget): LoadBalancerTarget[] {
  if ("server" in target) {
    return [
      {
        type: "server",
        serverId: target.server.id,
        usePrivateIp: target.use_private_ip,
        health: toHealth(target.health_status),
      },
    ];
  }
  if ("label_selector" in target) {
    return [
      {
        type: "label_selector",
        selector: target.label_selector.selector,
        servers: target.targets.map((entry) => ({
          serverId: entry.server.id,
          health: toHealth(entry.health_status),
        })),
      },
    ];
  }
  if ("ip" in target) {
    return [
      { type: "ip", ip: target.ip.ip, health: toHealth(target.health_status) },
    ];
  }
  return [];
}

export function toLoadBalancer(raw: RawLoadBalancer): LoadBalancer {
  return {
    id: raw.id,
    name: raw.name,
    type: raw.load_balancer_type.name,
    location: raw.location.name,
    ipv4: raw.public_net.ipv4.ip,
    ipv6: raw.public_net.ipv6.ip,
    publicInterfaceEnabled: raw.public_net.enabled,
    privateNetworks: raw.private_net.map((net) => ({
      networkId: net.network,
      ip: net.ip,
    })),
    algorithm: raw.algorithm.type,
    services: raw.services.map(toService),
    targets: raw.targets.flatMap(toTarget),
    outgoingTrafficBytes: raw.outgoing_traffic,
    includedTrafficBytes: raw.included_traffic,
    labels: raw.labels,
    protection: raw.protection,
    createdAt: raw.created,
  };
}

type RawServiceBody = NonNullable<
  CloudRequestBody<"/load_balancers">["services"]
>[number];

function toServiceBody(service: LoadBalancerService): RawServiceBody {
  const check = service.healthCheck;
  const base = {
    listen_port: service.listenPort,
    destination_port: service.destinationPort,
    proxyprotocol: service.proxyprotocol,
    health_check: {
      protocol: check.protocol,
      port: check.port,
      interval: check.intervalSeconds,
      timeout: check.timeoutSeconds,
      retries: check.retries,
      http: check.http
        ? {
            domain: check.http.domain,
            path: check.http.path,
            response: check.http.response ?? undefined,
            status_codes: check.http.statusCodes,
            tls: check.http.tls,
          }
        : undefined,
    },
  };
  const http = service.http ?? {
    stickySessions: false,
    cookieName: "HCLBSTICKY",
    cookieLifetimeSeconds: 300,
    certificateIds: [],
    redirectHttp: false,
  };
  const cookie = {
    cookie_name: http.cookieName,
    cookie_lifetime: http.cookieLifetimeSeconds,
    timeout_idle: 60,
    sticky_sessions: http.stickySessions,
  };
  if (service.protocol === "https") {
    return {
      ...base,
      protocol: "https",
      http: {
        ...cookie,
        certificates: http.certificateIds,
        redirect_http: http.redirectHttp,
      },
    };
  }
  if (service.protocol === "http") {
    return { ...base, protocol: "http", http: cookie };
  }
  return { ...base, protocol: "tcp" };
}

export function listLoadBalancers(
  client: CloudClient,
  filter: { labelSelector?: string } = {},
) {
  return fetchAllPages(
    (page) =>
      client.get("/load_balancers", {
        query: { ...page, label_selector: filter.labelSelector },
      }),
    (body) => body.load_balancers.map(toLoadBalancer),
  );
}

export function getLoadBalancer(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/load_balancers/{id}", { path: { id } });
    return toLoadBalancer(body.load_balancer);
  });
}

export interface CreateLoadBalancerInput {
  name: string;
  type: string;
  location: string;
  algorithm: LoadBalancerAlgorithm;
  // Hetzner network ID. The load balancer joins it at creation.
  networkId?: number;
  labels?: Record<string, string>;
}

export async function createLoadBalancer(
  client: CloudClient,
  input: CreateLoadBalancerInput,
) {
  const body = await client.post("/load_balancers", {
    body: {
      name: input.name,
      load_balancer_type: input.type,
      location: input.location,
      algorithm: { type: input.algorithm },
      network: input.networkId,
      labels: input.labels,
      public_interface: true,
    },
  });
  return {
    loadBalancer: toLoadBalancer(body.load_balancer),
    action: toAction(body.action),
  };
}

export async function deleteLoadBalancer(client: CloudClient, id: number) {
  await client.delete("/load_balancers/{id}", { path: { id } });
}

// Only server targets. Label selectors would match servers of other workspaces in the project.
export async function addLoadBalancerServerTarget(
  client: CloudClient,
  id: number,
  input: { serverId: number; usePrivateIp: boolean },
) {
  const body = await client.post("/load_balancers/{id}/actions/add_target", {
    path: { id },
    body: {
      type: "server",
      server: { id: input.serverId },
      use_private_ip: input.usePrivateIp,
    },
  });
  return toAction(body.action);
}

export async function removeLoadBalancerServerTarget(
  client: CloudClient,
  id: number,
  serverId: number,
) {
  const body = await client.post("/load_balancers/{id}/actions/remove_target", {
    path: { id },
    body: { type: "server", server: { id: serverId } },
  });
  return toAction(body.action);
}

export async function addLoadBalancerService(
  client: CloudClient,
  id: number,
  service: LoadBalancerService,
) {
  const body = await client.post("/load_balancers/{id}/actions/add_service", {
    path: { id },
    // The generated add_service body type intersects with Record<string, never> and fits no value.
    // The create body has the same service shape, so the body is built against that type.
    body: toServiceBody(service) as never,
  });
  return toAction(body.action);
}

// Hetzner finds the service by its listen port. The listen port itself cannot change.
export async function updateLoadBalancerService(
  client: CloudClient,
  id: number,
  service: LoadBalancerService,
) {
  const body = await client.post(
    "/load_balancers/{id}/actions/update_service",
    { path: { id }, body: toServiceBody(service) as never },
  );
  return toAction(body.action);
}

export async function deleteLoadBalancerService(
  client: CloudClient,
  id: number,
  listenPort: number,
) {
  const body = await client.post(
    "/load_balancers/{id}/actions/delete_service",
    { path: { id }, body: { listen_port: listenPort } },
  );
  return toAction(body.action);
}

export async function changeLoadBalancerType(
  client: CloudClient,
  id: number,
  type: string,
) {
  const body = await client.post("/load_balancers/{id}/actions/change_type", {
    path: { id },
    body: { load_balancer_type: type },
  });
  return toAction(body.action);
}

export async function changeLoadBalancerAlgorithm(
  client: CloudClient,
  id: number,
  algorithm: LoadBalancerAlgorithm,
) {
  const body = await client.post(
    "/load_balancers/{id}/actions/change_algorithm",
    { path: { id }, body: { type: algorithm } },
  );
  return toAction(body.action);
}
