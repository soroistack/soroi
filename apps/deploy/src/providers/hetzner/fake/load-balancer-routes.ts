import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  FakeEngine,
  RawLoadBalancer,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import {
  fakePricing,
  findFakeLocation,
} from "~/providers/hetzner/fake/catalog";
import {
  fail,
  invalidInput,
  notFound,
  numericParam,
  ok,
} from "~/providers/hetzner/fake/fake-http";

type RawService = RawLoadBalancer["services"][number];
type RawTarget = RawLoadBalancer["targets"][number];

const LIMITS: Record<string, { services: number; targets: number }> = {
  lb11: { services: 5, targets: 25 },
  lb21: { services: 15, targets: 75 },
  lb31: { services: 30, targets: 150 },
};

const healthCheck = z.object({
  protocol: z.enum(["tcp", "http"]),
  port: z.number().int(),
  interval: z.number().int(),
  timeout: z.number().int(),
  retries: z.number().int(),
  http: z
    .object({
      domain: z.string().nullable(),
      path: z.string(),
      response: z.string().optional(),
      status_codes: z.array(z.string()).optional(),
      tls: z.boolean().optional(),
    })
    .optional(),
});

const serviceBody = z.object({
  protocol: z.enum(["tcp", "http", "https"]),
  listen_port: z.number().int().min(1).max(65535),
  destination_port: z.number().int().min(1).max(65535),
  proxyprotocol: z.boolean(),
  health_check: healthCheck,
  http: z
    .object({
      cookie_name: z.string(),
      cookie_lifetime: z.number().int(),
      timeout_idle: z.number().int().optional(),
      sticky_sessions: z.boolean(),
      certificates: z.array(z.number()).optional(),
      redirect_http: z.boolean().optional(),
    })
    .optional(),
});

const createBody = z.object({
  name: z.string().min(1),
  load_balancer_type: z.string(),
  location: z.string(),
  algorithm: z.object({ type: z.enum(["round_robin", "least_connections"]) }),
  network: z.number().optional(),
  labels: z.record(z.string(), z.string()).optional(),
  public_interface: z.boolean().optional(),
});

const serverTarget = z.object({
  type: z.literal("server"),
  server: z.object({ id: z.number() }),
  use_private_ip: z.boolean().optional(),
});

function loadBalancerType(name: string) {
  const priced = fakePricing().load_balancer_types.find(
    (type) => type.name === name,
  );
  const limits = LIMITS[name];
  if (!priced || !limits) return null;
  return {
    id: priced.id,
    name,
    description: name.toUpperCase(),
    max_connections: limits.targets * 400,
    max_services: limits.services,
    max_targets: limits.targets,
    max_assigned_certificates: 10,
    deprecated: null,
    deprecation: null,
    prices: priced.prices,
  };
}

function findLoadBalancer(context: RouteContext) {
  const id = numericParam(context, "id");
  return (
    context.engine.state.loadBalancers.find((entry) => entry.id === id) ?? null
  );
}

// A server target is healthy on every service while its server runs.
function refreshHealth(engine: FakeEngine, lb: RawLoadBalancer) {
  lb.targets = lb.targets.map((target): RawTarget => {
    if (!("server" in target)) return target;
    const server = engine.state.servers.find(
      (entry) => entry.id === target.server.id,
    );
    return {
      ...target,
      health_status: lb.services.map((service) => ({
        listen_port: service.listen_port,
        status: server?.status === "running" ? "healthy" : "unhealthy",
      })),
    };
  });
}

// Keeps certificates' used_by in line with the HTTPS services that reference them.
function refreshCertificateUse(engine: FakeEngine) {
  for (const certificate of engine.state.certificates) {
    certificate.used_by = engine.state.loadBalancers
      .filter((lb) =>
        lb.services.some(
          (service) =>
            "http" in service &&
            "certificates" in service.http &&
            Array.isArray(service.http.certificates) &&
            service.http.certificates.includes(certificate.id),
        ),
      )
      .map((lb) => ({ id: lb.id, type: "load_balancer" }));
  }
}

function toRawService(body: z.infer<typeof serviceBody>): RawService {
  const check = {
    protocol: body.health_check.protocol,
    port: body.health_check.port,
    interval: body.health_check.interval,
    timeout: body.health_check.timeout,
    retries: body.health_check.retries,
    http: body.health_check.http
      ? {
          domain: body.health_check.http.domain,
          path: body.health_check.http.path,
          response: body.health_check.http.response,
          status_codes: body.health_check.http.status_codes ?? ["2??", "3??"],
          tls: body.health_check.http.tls ?? false,
        }
      : undefined,
  };
  const base = {
    listen_port: body.listen_port,
    destination_port: body.destination_port,
    proxyprotocol: body.proxyprotocol,
    health_check: check,
  };
  const cookie = {
    cookie_name: body.http?.cookie_name ?? "HCLBSTICKY",
    cookie_lifetime: body.http?.cookie_lifetime ?? 300,
    timeout_idle: body.http?.timeout_idle ?? 60,
    sticky_sessions: body.http?.sticky_sessions ?? false,
  };
  if (body.protocol === "https") {
    return {
      ...base,
      protocol: "https",
      http: {
        ...cookie,
        certificates: body.http?.certificates ?? [],
        redirect_http: body.http?.redirect_http ?? false,
      },
    };
  }
  if (body.protocol === "http")
    return { ...base, protocol: "http", http: cookie };
  return { ...base, protocol: "tcp" };
}

function checkCertificates(
  engine: FakeEngine,
  body: z.infer<typeof serviceBody>,
): Reply | null {
  if (body.protocol !== "https") return null;
  const ids = body.http?.certificates ?? [];
  if (ids.length === 0) {
    return invalidInput("http.certificates", "https needs a certificate");
  }
  const missing = ids.find(
    (id) => !engine.state.certificates.some((entry) => entry.id === id),
  );
  return missing === undefined ? null : notFound("certificate");
}

function lbAction(
  engine: FakeEngine,
  lb: RawLoadBalancer,
  command: string,
  onDone?: () => void,
) {
  const action = engine.startAction(
    command,
    [{ id: lb.id, type: "load_balancer" }],
    () => {
      onDone?.();
      refreshHealth(engine, lb);
    },
  );
  return ok({ action }, 201);
}

function createLoadBalancer(context: RouteContext): Reply {
  const { engine } = context;
  const parsed = createBody.safeParse(context.body);
  if (!parsed.success) return invalidInput("body", parsed.error.message);
  const input = parsed.data;
  const type = loadBalancerType(input.load_balancer_type);
  if (!type) return invalidInput("load_balancer_type", "unknown type");
  const location = findFakeLocation(input.location);
  if (!location) return invalidInput("location", "unknown location");
  if (engine.state.loadBalancers.some((lb) => lb.name === input.name)) {
    return fail(409, "uniqueness_error", "name is already used", {
      fields: [{ name: "name" }],
    });
  }
  const id = engine.nextId();
  const privateNet: RawLoadBalancer["private_net"] = [];
  if (input.network !== undefined) {
    const network = engine.state.networks.find(
      (entry) => entry.id === input.network,
    );
    if (!network) return notFound("network");
    const subnet = network.subnets.find(
      (entry) => entry.network_zone === location.network_zone,
    );
    if (!subnet?.ip_range) {
      return invalidInput("network", "network has no subnet in this zone");
    }
    const base = subnet.ip_range.split("/")[0]?.split(".").slice(0, 3);
    privateNet.push({
      network: network.id,
      ip: `${base?.join(".") ?? "10.0.1"}.${200 + (id % 50)}`,
    });
    network.load_balancers = [...(network.load_balancers ?? []), id];
  }
  const lb: RawLoadBalancer = {
    id,
    name: input.name,
    public_net: {
      enabled: input.public_interface ?? true,
      ipv4: {
        id: null,
        ip: `198.51.100.${id % 250}`,
        blocked: false,
        dns_ptr: null,
      },
      ipv6: {
        id: null,
        ip: `2001:db8:${id.toString(16)}::1`,
        blocked: false,
        dns_ptr: null,
      },
    },
    private_net: privateNet,
    location,
    load_balancer_type: type,
    protection: { delete: false },
    labels: input.labels ?? {},
    created: engine.isoNow(),
    services: [],
    targets: [],
    algorithm: input.algorithm,
    outgoing_traffic: 0,
    ingoing_traffic: 0,
    included_traffic:
      type.prices.find((price) => price.location === location.name)
        ?.included_traffic ?? 0,
  };
  engine.state.loadBalancers.push(lb);
  const action = engine.startAction("create_load_balancer", [
    { id, type: "load_balancer" },
  ]);
  return ok({ load_balancer: structuredClone(lb), action }, 201);
}

function withLoadBalancer(
  handle: (
    context: RouteContext,
    lb: RawLoadBalancer,
    engine: FakeEngine,
  ) => Reply,
) {
  return (context: RouteContext) => {
    const lb = findLoadBalancer(context);
    if (!lb) return notFound("load_balancer");
    if (context.engine.hasRunningAction("load_balancer", lb.id)) {
      return fail(423, "locked", "load balancer is locked by an action");
    }
    return handle(context, lb, context.engine);
  };
}

export const loadBalancerRoutes: Route[] = [
  { method: "POST", path: "/load_balancers", handle: createLoadBalancer },
  {
    method: "DELETE",
    path: "/load_balancers/{id}",
    handle: (context) => {
      const lb = findLoadBalancer(context);
      if (!lb) return notFound("load_balancer");
      const { state } = context.engine;
      state.loadBalancers = state.loadBalancers.filter((entry) => entry !== lb);
      for (const network of state.networks) {
        network.load_balancers = (network.load_balancers ?? []).filter(
          (entry) => entry !== lb.id,
        );
      }
      refreshCertificateUse(context.engine);
      return { status: 204 };
    },
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/add_target",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = serverTarget.safeParse(context.body);
      if (!parsed.success) {
        return invalidInput("type", "only server targets are supported");
      }
      const server = engine.state.servers.find(
        (entry) => entry.id === parsed.data.server.id,
      );
      if (!server) return notFound("server");
      if (
        lb.targets.some(
          (target) => "server" in target && target.server.id === server.id,
        )
      ) {
        return fail(409, "conflict", "target is already defined");
      }
      const usePrivateIp = parsed.data.use_private_ip ?? false;
      if (
        usePrivateIp &&
        !server.private_net.some((net) =>
          lb.private_net.some((own) => own.network === net.network),
        )
      ) {
        return invalidInput(
          "use_private_ip",
          "server and load balancer share no network",
        );
      }
      lb.targets.push({
        type: "server",
        server: { id: server.id, ip: server.public_net.ipv4?.ip ?? "" },
        health_status: lb.services.map((service) => ({
          listen_port: service.listen_port,
          status: "unknown",
        })),
        use_private_ip: usePrivateIp,
      });
      return lbAction(engine, lb, "add_target");
    }),
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/remove_target",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = serverTarget.safeParse(context.body);
      if (!parsed.success) return invalidInput("type", "server target only");
      const before = lb.targets.length;
      lb.targets = lb.targets.filter(
        (target) =>
          !("server" in target && target.server.id === parsed.data.server.id),
      );
      if (lb.targets.length === before) return notFound("target");
      return lbAction(engine, lb, "remove_target");
    }),
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/add_service",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = serviceBody.safeParse(context.body);
      if (!parsed.success) return invalidInput("service", parsed.error.message);
      if (
        lb.services.some(
          (service) => service.listen_port === parsed.data.listen_port,
        )
      ) {
        return fail(409, "conflict", "listen_port is already used");
      }
      const refused = checkCertificates(engine, parsed.data);
      if (refused) return refused;
      lb.services.push(toRawService(parsed.data));
      refreshCertificateUse(engine);
      refreshHealth(engine, lb);
      return lbAction(engine, lb, "add_service");
    }),
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/update_service",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = serviceBody.safeParse(context.body);
      if (!parsed.success) return invalidInput("service", parsed.error.message);
      const index = lb.services.findIndex(
        (service) => service.listen_port === parsed.data.listen_port,
      );
      if (index < 0) return notFound("service");
      const refused = checkCertificates(engine, parsed.data);
      if (refused) return refused;
      lb.services[index] = toRawService(parsed.data);
      refreshCertificateUse(engine);
      return lbAction(engine, lb, "update_service");
    }),
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/delete_service",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = z
        .object({ listen_port: z.number().int() })
        .safeParse(context.body);
      if (!parsed.success) return invalidInput("listen_port", "missing");
      const before = lb.services.length;
      lb.services = lb.services.filter(
        (service) => service.listen_port !== parsed.data.listen_port,
      );
      if (lb.services.length === before) return notFound("service");
      refreshCertificateUse(engine);
      refreshHealth(engine, lb);
      return lbAction(engine, lb, "delete_service");
    }),
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/change_type",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = z
        .object({ load_balancer_type: z.string() })
        .safeParse(context.body);
      if (!parsed.success) return invalidInput("load_balancer_type", "missing");
      const type = loadBalancerType(parsed.data.load_balancer_type);
      if (!type) return invalidInput("load_balancer_type", "unknown type");
      if (
        lb.services.length > type.max_services ||
        lb.targets.length > type.max_targets
      ) {
        return invalidInput("load_balancer_type", "type is too small");
      }
      return lbAction(engine, lb, "change_load_balancer_type", () => {
        lb.load_balancer_type = type;
      });
    }),
  },
  {
    method: "POST",
    path: "/load_balancers/{id}/actions/change_algorithm",
    handle: withLoadBalancer((context, lb, engine) => {
      const parsed = z
        .object({ type: z.enum(["round_robin", "least_connections"]) })
        .safeParse(context.body);
      if (!parsed.success) return invalidInput("type", "unknown algorithm");
      lb.algorithm = { type: parsed.data.type };
      return lbAction(engine, lb, "change_algorithm");
    }),
  },
];
