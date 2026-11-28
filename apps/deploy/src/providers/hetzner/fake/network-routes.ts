import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  RawFirewall,
  RawFloatingIp,
  RawNetwork,
  RawPrimaryIp,
  RawServer,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import { FAKE_LOCATIONS } from "~/providers/hetzner/fake/catalog";
import {
  fail,
  invalidInput,
  notFound,
  numericParam,
  ok,
} from "~/providers/hetzner/fake/fake-http";

const labels = z.record(z.string(), z.string());

const rule = z.object({
  direction: z.enum(["in", "out"]),
  protocol: z.enum(["tcp", "udp", "icmp", "esp", "gre"]),
  port: z.string().optional(),
  source_ips: z.array(z.string()).optional(),
  destination_ips: z.array(z.string()).optional(),
  description: z.string().nullable().optional(),
});

const serverTargets = z.array(
  z.object({
    type: z.literal("server"),
    server: z.object({ id: z.number() }),
  }),
);

const dnsPtrBody = z.object({ ip: z.string(), dns_ptr: z.string().nullable() });

function ipv4ToInt(ip: string) {
  return ip.split(".").reduce((value, part) => value * 256 + Number(part), 0);
}

function intToIpv4(value: number) {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 255).join(".");
}

function parseRange(cidr: string) {
  const [ip = "", prefix = ""] = cidr.split("/");
  const bits = Number(prefix);
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !(bits >= 8 && bits <= 30)) {
    return null;
  }
  const size = 2 ** (32 - bits);
  const start = Math.floor(ipv4ToInt(ip) / size) * size;
  return { start, end: start + size - 1 };
}

function inRange(ip: string, cidr: string) {
  const range = parseRange(cidr);
  const value = ipv4ToInt(ip);
  return range !== null && value >= range.start && value <= range.end;
}

function zoneOf(server: RawServer) {
  return (
    FAKE_LOCATIONS.find((entry) => entry.name === server.location.name)
      ?.network_zone ?? null
  );
}

function find<T extends { id: number }>(
  items: T[],
  context: RouteContext,
): T | null {
  const id = numericParam(context, "id");
  return items.find((item) => item.id === id) ?? null;
}

function findServer(context: RouteContext, id: number) {
  return context.engine.state.servers.find((server) => server.id === id);
}

function withNetwork(
  context: RouteContext,
  handle: (network: RawNetwork) => Reply,
) {
  const network = find(context.engine.state.networks, context);
  return network ? handle(network) : notFound("network");
}

function withFirewall(
  context: RouteContext,
  handle: (firewall: RawFirewall) => Reply,
) {
  const firewall = find(context.engine.state.firewalls, context);
  return firewall ? handle(firewall) : notFound("firewall");
}

function withPrimaryIp(
  context: RouteContext,
  handle: (ip: RawPrimaryIp) => Reply,
) {
  const ip = find(context.engine.state.primaryIps, context);
  return ip ? handle(ip) : notFound("primary_ip");
}

function withFloatingIp(
  context: RouteContext,
  handle: (ip: RawFloatingIp) => Reply,
) {
  const ip = find(context.engine.state.floatingIps, context);
  return ip ? handle(ip) : notFound("floating_ip");
}

function nameTaken(
  items: { id: number; name: string }[],
  name: string,
  exceptId = -1,
) {
  return items.some((item) => item.name === name && item.id !== exceptId);
}

function uniqueName() {
  return fail(409, "uniqueness_error", "name is already used", {
    fields: [{ name: "name" }],
  });
}

// The next free host address in a subnet. The first address belongs to the gateway.
export function freeAddress(
  network: RawNetwork,
  subnetRange: string,
  servers: RawServer[],
) {
  const range = parseRange(subnetRange);
  if (!range) return undefined;
  const used = new Set(
    servers.flatMap((server) =>
      server.private_net.flatMap((net) =>
        net.network === network.id && net.ip ? [net.ip] : [],
      ),
    ),
  );
  for (let value = range.start + 2; value < range.end; value += 1) {
    const ip = intToIpv4(value);
    if (!used.has(ip)) return ip;
  }
  return undefined;
}

function primaryIpAddress(id: number, type: "ipv4" | "ipv6") {
  return type === "ipv4"
    ? `198.51.100.${id % 250}`
    : `2001:db8:${(id % 65_000).toString(16)}::/64`;
}

function floatingIpAddress(id: number, type: "ipv4" | "ipv6") {
  return type === "ipv4"
    ? `203.0.113.${id % 250}`
    : `2001:db8:f${(id % 4000).toString(16)}::/64`;
}

// Hetzner sets the PTR of one address. For an IPv6 /64 it lists each address that has one.
function setDnsPtr(
  entries: { ip: string; dns_ptr: string }[],
  ip: string,
  dnsPtr: string | null,
) {
  const rest = entries.filter((entry) => entry.ip !== ip);
  return dnsPtr === null ? rest : [...rest, { ip, dns_ptr: dnsPtr }];
}

const networkRoutes: Route[] = [
  {
    method: "POST",
    path: "/networks",
    handle: ({ engine, body }) => {
      const parsed = z
        .object({
          name: z.string().min(1),
          ip_range: z.string(),
          labels: labels.optional(),
          subnets: z
            .array(
              z.object({
                type: z.literal("cloud"),
                ip_range: z.string().optional(),
                network_zone: z.string(),
              }),
            )
            .optional(),
        })
        .safeParse(body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const input = parsed.data;
      if (nameTaken(engine.state.networks, input.name)) return uniqueName();
      const range = parseRange(input.ip_range);
      if (!range) return invalidInput("ip_range", "invalid ip range");
      const gateway = intToIpv4(range.start + 1);
      const subnets = (input.subnets ?? []).map((subnet) => ({
        type: "cloud" as const,
        ip_range: subnet.ip_range ?? `${intToIpv4(range.start)}/24`,
        network_zone: subnet.network_zone,
        gateway,
      }));
      if (
        subnets.some(
          (subnet) =>
            !inRange(subnet.ip_range.split("/")[0] ?? "", input.ip_range),
        )
      ) {
        return invalidInput("subnets", "subnet is outside the network range");
      }
      const network: RawNetwork = {
        id: engine.nextId(),
        name: input.name,
        ip_range: input.ip_range,
        subnets,
        routes: [],
        servers: [],
        load_balancers: [],
        protection: { delete: false },
        labels: input.labels ?? {},
        created: engine.isoNow(),
        expose_routes_to_vswitch: false,
      };
      engine.state.networks.push(network);
      return ok({ network: structuredClone(network) }, 201);
    },
  },
  {
    method: "PUT",
    path: "/networks/{id}",
    handle: (context) =>
      withNetwork(context, (network) => {
        const parsed = z
          .object({
            name: z.string().min(1).optional(),
            labels: labels.optional(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { name, labels: next } = parsed.data;
        if (name !== undefined) {
          if (nameTaken(context.engine.state.networks, name, network.id)) {
            return uniqueName();
          }
          network.name = name;
        }
        if (next !== undefined) network.labels = next;
        return ok({ network: structuredClone(network) });
      }),
  },
  {
    method: "DELETE",
    path: "/networks/{id}",
    handle: (context) =>
      withNetwork(context, (network) => {
        const { state } = context.engine;
        for (const server of state.servers) {
          server.private_net = server.private_net.filter(
            (net) => net.network !== network.id,
          );
        }
        state.networks = state.networks.filter((entry) => entry !== network);
        return { status: 204 };
      }),
  },
  {
    method: "POST",
    path: "/networks/{id}/actions/add_subnet",
    handle: (context) =>
      withNetwork(context, (network) => {
        const parsed = z
          .object({
            type: z.literal("cloud"),
            ip_range: z.string(),
            network_zone: z.string(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { ip_range, network_zone } = parsed.data;
        const range = parseRange(ip_range);
        const outer = parseRange(network.ip_range);
        if (
          !range ||
          !outer ||
          range.start < outer.start ||
          range.end > outer.end
        ) {
          return invalidInput(
            "ip_range",
            "subnet is outside the network range",
          );
        }
        const overlaps = network.subnets.some((subnet) => {
          const other = parseRange(subnet.ip_range ?? "");
          return (
            other !== null &&
            other.start <= range.end &&
            range.start <= other.end
          );
        });
        if (overlaps)
          return fail(409, "conflict", "subnet overlaps another subnet");
        const action = context.engine.startAction(
          "add_subnet",
          [{ id: network.id, type: "network" }],
          () => {
            network.subnets.push({
              type: "cloud",
              ip_range,
              network_zone,
              gateway: intToIpv4(outer.start + 1),
            });
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/networks/{id}/actions/delete_subnet",
    handle: (context) =>
      withNetwork(context, (network) => {
        const parsed = z
          .object({ ip_range: z.string() })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { ip_range } = parsed.data;
        if (!network.subnets.some((subnet) => subnet.ip_range === ip_range)) {
          return notFound("subnet");
        }
        const inUse = context.engine.state.servers.some((server) =>
          server.private_net.some(
            (net) =>
              net.network === network.id &&
              net.ip !== undefined &&
              inRange(net.ip, ip_range),
          ),
        );
        if (inUse) return fail(409, "conflict", "subnet has attached servers");
        const action = context.engine.startAction(
          "delete_subnet",
          [{ id: network.id, type: "network" }],
          () => {
            network.subnets = network.subnets.filter(
              (subnet) => subnet.ip_range !== ip_range,
            );
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/servers/{id}/actions/attach_to_network",
    handle: (context) => {
      const { state } = context.engine;
      const server = find(state.servers, context);
      if (!server) return notFound("server");
      const parsed = z
        .object({ network: z.number(), ip: z.string().optional() })
        .safeParse(context.body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const network = state.networks.find(
        (entry) => entry.id === parsed.data.network,
      );
      if (!network) return notFound("network");
      if (server.private_net.some((net) => net.network === network.id)) {
        return fail(
          409,
          "conflict",
          "server is already attached to the network",
        );
      }
      const zone = zoneOf(server);
      const subnet = network.subnets.find(
        (entry) => entry.network_zone === zone,
      );
      if (!subnet?.ip_range) {
        return invalidInput(
          "network",
          "network has no subnet in the server's network zone",
        );
      }
      let ip = parsed.data.ip;
      if (ip === undefined) {
        ip = freeAddress(network, subnet.ip_range, state.servers);
        if (ip === undefined)
          return fail(409, "conflict", "no free ip in subnet");
      } else {
        const wanted = ip;
        if (!inRange(wanted, subnet.ip_range)) {
          return invalidInput("ip", "ip is outside the subnet");
        }
        const taken = state.servers.some((entry) =>
          entry.private_net.some(
            (net) => net.network === network.id && net.ip === wanted,
          ),
        );
        if (taken) return fail(409, "conflict", "ip is already used");
      }
      const address = ip;
      const action = context.engine.startAction(
        "attach_to_network",
        [
          { id: server.id, type: "server" },
          { id: network.id, type: "network" },
        ],
        () => {
          server.private_net.push({
            network: network.id,
            ip: address,
            alias_ips: [],
            mac_address: "86:00:00:00:00:02",
          });
          network.servers.push(server.id);
        },
      );
      return ok({ action }, 201);
    },
  },
  {
    method: "POST",
    path: "/servers/{id}/actions/detach_from_network",
    handle: (context) => {
      const { state } = context.engine;
      const server = find(state.servers, context);
      if (!server) return notFound("server");
      const parsed = z.object({ network: z.number() }).safeParse(context.body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const networkId = parsed.data.network;
      if (!server.private_net.some((net) => net.network === networkId)) {
        return fail(409, "conflict", "server is not attached to the network");
      }
      const action = context.engine.startAction(
        "detach_from_network",
        [
          { id: server.id, type: "server" },
          { id: networkId, type: "network" },
        ],
        () => {
          server.private_net = server.private_net.filter(
            (net) => net.network !== networkId,
          );
          const network = state.networks.find(
            (entry) => entry.id === networkId,
          );
          if (network) {
            network.servers = network.servers.filter((id) => id !== server.id);
          }
        },
      );
      return ok({ action }, 201);
    },
  },
];

function toRawRules(rules: z.infer<typeof rule>[]): RawFirewall["rules"] {
  return rules.map((entry) => ({
    direction: entry.direction,
    protocol: entry.protocol,
    port: entry.port ?? null,
    source_ips: entry.source_ips ?? [],
    destination_ips: entry.destination_ips ?? [],
    description: entry.description ?? null,
  }));
}

function appliedServerIds(firewall: RawFirewall) {
  return firewall.applied_to.flatMap((target) =>
    target.type === "server" && target.server ? [target.server.id] : [],
  );
}

const firewallRoutes: Route[] = [
  {
    method: "PUT",
    path: "/firewalls/{id}",
    handle: (context) =>
      withFirewall(context, (firewall) => {
        const parsed = z
          .object({
            name: z.string().min(1).optional(),
            labels: labels.optional(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { name, labels: next } = parsed.data;
        if (name !== undefined) {
          if (nameTaken(context.engine.state.firewalls, name, firewall.id)) {
            return uniqueName();
          }
          firewall.name = name;
        }
        if (next !== undefined) firewall.labels = next;
        return ok({ firewall: structuredClone(firewall) });
      }),
  },
  {
    method: "DELETE",
    path: "/firewalls/{id}",
    handle: (context) =>
      withFirewall(context, (firewall) => {
        if (firewall.applied_to.length > 0) {
          return fail(409, "conflict", "firewall is still in use");
        }
        const { state } = context.engine;
        state.firewalls = state.firewalls.filter((entry) => entry !== firewall);
        return { status: 204 };
      }),
  },
  {
    method: "POST",
    path: "/firewalls/{id}/actions/set_rules",
    handle: (context) =>
      withFirewall(context, (firewall) => {
        const parsed = z
          .object({ rules: z.array(rule) })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("rules", parsed.error.message);
        firewall.rules = toRawRules(parsed.data.rules);
        const actions = [
          context.engine.startAction("set_firewall_rules", [
            { id: firewall.id, type: "firewall" },
          ]),
          ...appliedServerIds(firewall).map((serverId) =>
            context.engine.startAction("apply_firewall", [
              { id: firewall.id, type: "firewall" },
              { id: serverId, type: "server" },
            ]),
          ),
        ];
        return ok({ actions }, 201);
      }),
  },
  {
    method: "POST",
    path: "/firewalls/{id}/actions/apply_to_resources",
    handle: (context) =>
      withFirewall(context, (firewall) => {
        const parsed = z
          .object({ apply_to: serverTargets })
          .safeParse(context.body);
        if (!parsed.success)
          return invalidInput("apply_to", parsed.error.message);
        const applied = appliedServerIds(firewall);
        const actions = [];
        for (const target of parsed.data.apply_to) {
          const server = findServer(context, target.server.id);
          if (!server) return notFound("server");
          if (applied.includes(server.id)) {
            return fail(409, "conflict", "firewall is already applied");
          }
        }
        for (const target of parsed.data.apply_to) {
          const server = findServer(context, target.server.id);
          if (!server) continue;
          firewall.applied_to.push({
            type: "server",
            server: { id: server.id },
          });
          actions.push(
            context.engine.startAction(
              "apply_firewall",
              [
                { id: firewall.id, type: "firewall" },
                { id: server.id, type: "server" },
              ],
              () => {
                const list = server.public_net.firewalls ?? [];
                server.public_net.firewalls = [
                  ...list.filter((entry) => entry.id !== firewall.id),
                  { id: firewall.id, status: "applied" },
                ];
              },
            ),
          );
        }
        return ok({ actions }, 201);
      }),
  },
  {
    method: "POST",
    path: "/firewalls/{id}/actions/remove_from_resources",
    handle: (context) =>
      withFirewall(context, (firewall) => {
        const parsed = z
          .object({ remove_from: serverTargets })
          .safeParse(context.body);
        if (!parsed.success)
          return invalidInput("remove_from", parsed.error.message);
        const applied = appliedServerIds(firewall);
        const ids = parsed.data.remove_from.map((target) => target.server.id);
        if (ids.some((id) => !applied.includes(id))) {
          return fail(409, "conflict", "firewall is not applied to the server");
        }
        firewall.applied_to = firewall.applied_to.filter(
          (target) =>
            !(
              target.type === "server" &&
              target.server &&
              ids.includes(target.server.id)
            ),
        );
        const actions = ids.map((serverId) =>
          context.engine.startAction(
            "remove_firewall",
            [
              { id: firewall.id, type: "firewall" },
              { id: serverId, type: "server" },
            ],
            () => {
              const server = findServer(context, serverId);
              if (server) {
                server.public_net.firewalls = (
                  server.public_net.firewalls ?? []
                ).filter((entry) => entry.id !== firewall.id);
              }
            },
          ),
        );
        return ok({ actions }, 201);
      }),
  },
];

const primaryIpRoutes: Route[] = [
  {
    method: "POST",
    path: "/primary_ips",
    handle: ({ engine, body }) => {
      const parsed = z
        .object({
          name: z.string().min(1),
          type: z.enum(["ipv4", "ipv6"]),
          location: z.string(),
          assignee_type: z.enum(["server", "unassigned"]).optional(),
          assignee_id: z.number().nullable().optional(),
          auto_delete: z.boolean().optional(),
          labels: labels.optional(),
        })
        .safeParse(body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const input = parsed.data;
      if (nameTaken(engine.state.primaryIps, input.name)) return uniqueName();
      const location = FAKE_LOCATIONS.find(
        (entry) => entry.name === input.location,
      );
      if (!location) return invalidInput("location", "location not found");
      const id = engine.nextId();
      const primaryIp: RawPrimaryIp = {
        id,
        name: input.name,
        labels: input.labels ?? {},
        created: engine.isoNow(),
        blocked: false,
        location: structuredClone(location),
        ip: primaryIpAddress(id, input.type),
        dns_ptr: [],
        protection: { delete: false },
        type: input.type,
        auto_delete: input.auto_delete ?? false,
        assignee_type: "server",
        assignee_id: null,
      };
      engine.state.primaryIps.push(primaryIp);
      return ok({ primary_ip: structuredClone(primaryIp), action: null }, 201);
    },
  },
  {
    method: "PUT",
    path: "/primary_ips/{id}",
    handle: (context) =>
      withPrimaryIp(context, (primaryIp) => {
        const parsed = z
          .object({
            name: z.string().min(1).optional(),
            auto_delete: z.boolean().optional(),
            labels: labels.optional(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { name, auto_delete, labels: next } = parsed.data;
        if (name !== undefined) {
          if (nameTaken(context.engine.state.primaryIps, name, primaryIp.id)) {
            return uniqueName();
          }
          primaryIp.name = name;
        }
        if (auto_delete !== undefined) primaryIp.auto_delete = auto_delete;
        if (next !== undefined) primaryIp.labels = next;
        return ok({ primary_ip: structuredClone(primaryIp) });
      }),
  },
  {
    method: "DELETE",
    path: "/primary_ips/{id}",
    handle: (context) =>
      withPrimaryIp(context, (primaryIp) => {
        const { state } = context.engine;
        const server =
          primaryIp.assignee_id === null
            ? undefined
            : findServer(context, primaryIp.assignee_id);
        if (server && server.status !== "off") {
          return fail(409, "conflict", "server must be powered off");
        }
        if (server) detachPrimaryIp(server, primaryIp);
        state.primaryIps = state.primaryIps.filter(
          (entry) => entry !== primaryIp,
        );
        return { status: 204 };
      }),
  },
  {
    method: "POST",
    path: "/primary_ips/{id}/actions/assign",
    handle: (context) =>
      withPrimaryIp(context, (primaryIp) => {
        const parsed = z
          .object({
            assignee_type: z.literal("server"),
            assignee_id: z.number(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const server = findServer(context, parsed.data.assignee_id);
        if (!server) return notFound("server");
        if (primaryIp.assignee_id !== null) {
          return fail(409, "conflict", "primary ip is already assigned");
        }
        if (server.status !== "off") {
          return fail(409, "conflict", "server must be powered off");
        }
        if (server.location.name !== primaryIp.location.name) {
          return invalidInput("assignee_id", "server is in another location");
        }
        const slot =
          primaryIp.type === "ipv4"
            ? server.public_net.ipv4
            : server.public_net.ipv6;
        if (slot)
          return fail(
            409,
            "conflict",
            "server already has a primary ip of this type",
          );
        primaryIp.assignee_id = server.id;
        const action = context.engine.startAction(
          "assign_primary_ip",
          [
            { id: primaryIp.id, type: "primary_ip" },
            { id: server.id, type: "server" },
          ],
          () => {
            if (primaryIp.type === "ipv4") {
              server.public_net.ipv4 = {
                id: primaryIp.id,
                ip: primaryIp.ip,
                blocked: false,
                dns_ptr: primaryIp.dns_ptr[0]?.dns_ptr ?? "",
              };
            } else {
              server.public_net.ipv6 = {
                id: primaryIp.id,
                ip: primaryIp.ip,
                blocked: false,
                dns_ptr: [],
              };
            }
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/primary_ips/{id}/actions/unassign",
    handle: (context) =>
      withPrimaryIp(context, (primaryIp) => {
        if (primaryIp.assignee_id === null) {
          return fail(409, "conflict", "primary ip is not assigned");
        }
        const server = findServer(context, primaryIp.assignee_id);
        if (server && server.status !== "off") {
          return fail(409, "conflict", "server must be powered off");
        }
        const serverId = primaryIp.assignee_id;
        const action = context.engine.startAction(
          "unassign_primary_ip",
          [
            { id: primaryIp.id, type: "primary_ip" },
            { id: serverId, type: "server" },
          ],
          () => {
            primaryIp.assignee_id = null;
            if (server) detachPrimaryIp(server, primaryIp);
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/primary_ips/{id}/actions/change_dns_ptr",
    handle: (context) =>
      withPrimaryIp(context, (primaryIp) => {
        const parsed = dnsPtrBody.safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { ip, dns_ptr } = parsed.data;
        primaryIp.dns_ptr = setDnsPtr(primaryIp.dns_ptr, ip, dns_ptr);
        const action = context.engine.startAction("change_dns_ptr", [
          { id: primaryIp.id, type: "primary_ip" },
        ]);
        return ok({ action }, 201);
      }),
  },
];

function detachPrimaryIp(server: RawServer, primaryIp: RawPrimaryIp) {
  if (server.public_net.ipv4?.id === primaryIp.id)
    server.public_net.ipv4 = null;
  if (server.public_net.ipv6?.id === primaryIp.id)
    server.public_net.ipv6 = null;
}

const floatingIpRoutes: Route[] = [
  {
    method: "POST",
    path: "/floating_ips",
    handle: ({ engine, body }) => {
      const parsed = z
        .object({
          name: z.string().min(1).optional(),
          type: z.enum(["ipv4", "ipv6"]),
          home_location: z.string(),
          description: z.string().nullable().optional(),
          labels: labels.optional(),
        })
        .safeParse(body);
      if (!parsed.success) return invalidInput("body", parsed.error.message);
      const input = parsed.data;
      const id = engine.nextId();
      const name = input.name ?? `floating_ip-${id}`;
      if (nameTaken(engine.state.floatingIps, name)) return uniqueName();
      const location = FAKE_LOCATIONS.find(
        (entry) => entry.name === input.home_location,
      );
      if (!location) return invalidInput("home_location", "location not found");
      const floatingIp: RawFloatingIp = {
        id,
        name,
        description: input.description ?? null,
        ip: floatingIpAddress(id, input.type),
        type: input.type,
        server: null,
        dns_ptr: [],
        home_location: structuredClone(location),
        blocked: false,
        protection: { delete: false },
        labels: input.labels ?? {},
        created: engine.isoNow(),
      };
      engine.state.floatingIps.push(floatingIp);
      return ok(
        { floating_ip: structuredClone(floatingIp), action: null },
        201,
      );
    },
  },
  {
    method: "PUT",
    path: "/floating_ips/{id}",
    handle: (context) =>
      withFloatingIp(context, (floatingIp) => {
        const parsed = z
          .object({
            name: z.string().min(1).optional(),
            description: z.string().optional(),
            labels: labels.optional(),
          })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { name, description, labels: next } = parsed.data;
        if (name !== undefined) {
          if (
            nameTaken(context.engine.state.floatingIps, name, floatingIp.id)
          ) {
            return uniqueName();
          }
          floatingIp.name = name;
        }
        if (description !== undefined) floatingIp.description = description;
        if (next !== undefined) floatingIp.labels = next;
        return ok({ floating_ip: structuredClone(floatingIp) });
      }),
  },
  {
    method: "DELETE",
    path: "/floating_ips/{id}",
    handle: (context) =>
      withFloatingIp(context, (floatingIp) => {
        const { state } = context.engine;
        if (floatingIp.server !== null) {
          const server = findServer(context, floatingIp.server);
          if (server) removeFloatingIp(server, floatingIp.id);
        }
        state.floatingIps = state.floatingIps.filter(
          (entry) => entry !== floatingIp,
        );
        return { status: 204 };
      }),
  },
  {
    method: "POST",
    path: "/floating_ips/{id}/actions/assign",
    handle: (context) =>
      withFloatingIp(context, (floatingIp) => {
        const parsed = z.object({ server: z.number() }).safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const server = findServer(context, parsed.data.server);
        if (!server) return notFound("server");
        if (zoneOf(server) !== floatingIp.home_location.network_zone) {
          return invalidInput("server", "server is in another network zone");
        }
        const previous = floatingIp.server;
        floatingIp.server = server.id;
        const action = context.engine.startAction(
          "assign_floating_ip",
          [
            { id: floatingIp.id, type: "floating_ip" },
            { id: server.id, type: "server" },
          ],
          () => {
            const old =
              previous === null ? undefined : findServer(context, previous);
            if (old) removeFloatingIp(old, floatingIp.id);
            server.public_net.floating_ips = [
              ...server.public_net.floating_ips.filter(
                (id) => id !== floatingIp.id,
              ),
              floatingIp.id,
            ];
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/floating_ips/{id}/actions/unassign",
    handle: (context) =>
      withFloatingIp(context, (floatingIp) => {
        const serverId = floatingIp.server;
        floatingIp.server = null;
        const action = context.engine.startAction(
          "unassign_floating_ip",
          [{ id: floatingIp.id, type: "floating_ip" }],
          () => {
            const server =
              serverId === null ? undefined : findServer(context, serverId);
            if (server) removeFloatingIp(server, floatingIp.id);
          },
        );
        return ok({ action }, 201);
      }),
  },
  {
    method: "POST",
    path: "/floating_ips/{id}/actions/change_dns_ptr",
    handle: (context) =>
      withFloatingIp(context, (floatingIp) => {
        const parsed = dnsPtrBody.safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        const { ip, dns_ptr } = parsed.data;
        floatingIp.dns_ptr = setDnsPtr(floatingIp.dns_ptr, ip, dns_ptr);
        const action = context.engine.startAction("change_dns_ptr", [
          { id: floatingIp.id, type: "floating_ip" },
        ]);
        return ok({ action }, 201);
      }),
  },
];

function removeFloatingIp(server: RawServer, floatingIpId: number) {
  server.public_net.floating_ips = server.public_net.floating_ips.filter(
    (id) => id !== floatingIpId,
  );
}

// Write routes for networks, firewalls, primary IPs and floating IPs. Effects apply when the action finishes.
export const networkingRoutes: Route[] = [
  ...networkRoutes,
  ...firewallRoutes,
  ...primaryIpRoutes,
  ...floatingIpRoutes,
];
