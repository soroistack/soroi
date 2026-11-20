import type {
  Reply,
  Route,
  RouteContext,
} from "~/providers/hetzner/fake/fake-http";
import type {
  RawImage,
  RawNetwork,
  RawPrimaryIp,
  RawServer,
} from "~/providers/hetzner/fake/fake-state";
import { z } from "zod/v4";
import {
  FAKE_IMAGES,
  fakeServerTypes,
  findFakeLocation,
} from "~/providers/hetzner/fake/catalog";
import {
  fail,
  filterListed,
  invalidInput,
  notFound,
  numericParam,
  ok,
  paginate,
} from "~/providers/hetzner/fake/fake-http";
import { freeAddress } from "~/providers/hetzner/fake/network-routes";

const labels = z.record(z.string(), z.string());

const createServerBody = z.object({
  name: z.string().min(1),
  server_type: z.string(),
  image: z.string(),
  location: z.string().optional(),
  ssh_keys: z.array(z.string()).optional(),
  labels: labels.optional(),
  networks: z.array(z.number()).optional(),
  firewalls: z.array(z.object({ firewall: z.number() })).optional(),
  volumes: z.array(z.number()).optional(),
  placement_group: z.number().optional(),
  start_after_create: z.boolean().optional(),
  user_data: z.string().optional(),
  public_net: z
    .object({
      enable_ipv4: z.boolean().optional(),
      enable_ipv6: z.boolean().optional(),
    })
    .optional(),
});

const updateServerBody = z.object({
  name: z.string().min(1).optional(),
  labels: labels.optional(),
});

// Hetzner action command, status while the action runs, and status when it is done.
const POWER_TRANSITIONS: Record<
  string,
  { command: string; during: RawServer["status"]; after: RawServer["status"] }
> = {
  poweron: { command: "start_server", during: "starting", after: "running" },
  poweroff: { command: "stop_server", during: "stopping", after: "off" },
  shutdown: { command: "shutdown_server", during: "stopping", after: "off" },
  reboot: { command: "reboot_server", during: "running", after: "running" },
  reset: { command: "reset_server", during: "running", after: "running" },
};

export const serverRoutes: Route[] = [
  {
    method: "GET",
    path: "/servers",
    handle: ({ engine, query }) => {
      const statuses = query.getAll("status");
      const servers = filterListed(engine.state.servers, query).filter(
        (server) => statuses.length === 0 || statuses.includes(server.status),
      );
      return paginate("servers", servers, query);
    },
  },
  {
    method: "POST",
    path: "/servers",
    handle: createServer,
  },
  {
    method: "GET",
    path: "/servers/{id}",
    handle: (context) =>
      withServer(context, (server) => ok({ server: structuredClone(server) })),
  },
  {
    method: "PUT",
    path: "/servers/{id}",
    handle: (context) =>
      withServer(context, (server) => {
        const parsed = updateServerBody.safeParse(context.body);
        if (!parsed.success) return invalidInput("body", parsed.error.message);
        if (parsed.data.name !== undefined) server.name = parsed.data.name;
        if (parsed.data.labels !== undefined)
          server.labels = parsed.data.labels;
        return ok({ server: structuredClone(server) });
      }),
  },
  {
    method: "DELETE",
    path: "/servers/{id}",
    handle: (context) =>
      withUnlockedServer(context, (server) => {
        server.status = "deleting";
        const action = context.engine.startAction(
          "delete_server",
          [{ id: server.id, type: "server" }],
          () => removeServer(context, server),
        );
        return ok({ action });
      }),
  },
  ...Object.entries(POWER_TRANSITIONS).map(([command, transition]): Route => ({
    method: "POST",
    path: `/servers/{id}/actions/${command}`,
    handle: (context) =>
      withUnlockedServer(context, (server) => {
        server.status = transition.during;
        const action = context.engine.startAction(
          transition.command,
          [{ id: server.id, type: "server" }],
          () => {
            server.status = transition.after;
          },
        );
        return ok({ action }, 201);
      }),
  })),
  {
    method: "POST",
    path: "/servers/{id}/actions/rebuild",
    handle: (context) =>
      withUnlockedServer(context, (server) => {
        const parsed = z.object({ image: z.string() }).safeParse(context.body);
        if (!parsed.success) return invalidInput("image", "is required");
        const image = findImage(
          parsed.data.image,
          server.server_type.architecture,
          context.engine.state.images,
        );
        if (!image) return invalidInput("image", "image not found");
        server.status = "rebuilding";
        const action = context.engine.startAction(
          "rebuild_server",
          [{ id: server.id, type: "server" }],
          () => {
            server.status = "running";
            server.image = structuredClone(image);
          },
        );
        return ok({ action, root_password: null }, 201);
      }),
  },
  {
    method: "POST",
    path: "/servers/{id}/actions/change_type",
    handle: (context) =>
      withUnlockedServer(context, (server) => {
        const parsed = z
          .object({ server_type: z.string(), upgrade_disk: z.boolean() })
          .safeParse(context.body);
        if (!parsed.success) return invalidInput("server_type", "is required");
        const serverType = fakeServerTypes(
          context.engine.state.serverTypeStock,
        ).find((type) => type.name === parsed.data.server_type);
        if (!serverType)
          return invalidInput("server_type", "server type not found");
        if (server.status !== "off") {
          return invalidInput("server", "server must be powered off");
        }
        const stock = serverType.locations.find(
          (entry) => entry.name === server.location.name,
        );
        if (!stock?.available) {
          return fail(
            412,
            "resource_unavailable",
            `server type ${serverType.name} is not available in ${server.location.name}`,
          );
        }
        const action = context.engine.startAction(
          "change_server_type",
          [{ id: server.id, type: "server" }],
          () => {
            server.server_type = structuredClone(serverType);
            if (parsed.data.upgrade_disk)
              server.primary_disk_size = serverType.disk;
          },
        );
        return ok({ action }, 201);
      }),
  },
  ...(
    [
      ["enable_backup", "22-02"],
      ["disable_backup", null],
    ] as const
  ).map(([command, window]): Route => ({
    method: "POST",
    path: `/servers/{id}/actions/${command}`,
    handle: (context) =>
      withUnlockedServer(context, (server) => {
        const action = context.engine.startAction(
          command,
          [{ id: server.id, type: "server" }],
          () => {
            server.backup_window = window;
          },
        );
        return ok({ action }, 201);
      }),
  })),
  {
    method: "GET",
    path: "/servers/{id}/metrics",
    handle: (context) => withServer(context, () => metrics(context)),
  },
];

function withServer(
  context: RouteContext,
  handle: (server: RawServer) => Reply,
): Reply {
  const id = numericParam(context, "id");
  const server = context.engine.state.servers.find((entry) => entry.id === id);
  return server ? handle(server) : notFound("server");
}

// Hetzner rejects a new action while another one runs on the same server.
function withUnlockedServer(
  context: RouteContext,
  handle: (server: RawServer) => Reply,
): Reply {
  return withServer(context, (server) =>
    context.engine.hasRunningAction("server", server.id)
      ? fail(423, "locked", "server is locked")
      : handle(server),
  );
}

// Snapshots in the state count too, so servers can be created or rebuilt from them.
function findImage(
  nameOrId: string,
  architecture: "x86" | "arm",
  snapshots: readonly RawImage[] = [],
) {
  return (
    [...FAKE_IMAGES, ...snapshots].find(
      (image) =>
        (image.name === nameOrId || String(image.id) === nameOrId) &&
        image.architecture === architecture,
    ) ?? null
  );
}

function createServer(context: RouteContext): Reply {
  const { engine } = context;
  const parsed = createServerBody.safeParse(context.body);
  if (!parsed.success) return invalidInput("body", parsed.error.message);
  const input = parsed.data;

  if (engine.state.servers.some((server) => server.name === input.name)) {
    return fail(409, "uniqueness_error", "server name is already used", {
      fields: [{ name: "name" }],
    });
  }
  const serverType = fakeServerTypes(engine.state.serverTypeStock).find(
    (type) => type.name === input.server_type,
  );
  if (!serverType) return invalidInput("server_type", "server type not found");
  const location = findFakeLocation(input.location ?? "fsn1");
  if (!location) return invalidInput("location", "location not found");
  const availability = serverType.locations.find(
    (entry) => entry.name === location.name,
  );
  if (!availability?.available) {
    return fail(
      412,
      "resource_unavailable",
      `server type ${serverType.name} is not available in ${location.name}`,
    );
  }
  const image = findImage(
    input.image,
    serverType.architecture,
    engine.state.images,
  );
  if (!image) return invalidInput("image", "image not found");
  const sshKeys = input.ssh_keys ?? [];
  const missingKey = sshKeys.find(
    (key) =>
      !engine.state.sshKeys.some(
        (entry) => entry.name === key || String(entry.id) === key,
      ),
  );
  if (missingKey !== undefined) {
    return invalidInput("ssh_keys", `ssh key ${missingKey} not found`);
  }

  const links = resolveLinks(context, input, location);
  if ("status" in links) return links;

  const id = engine.nextId();
  const enableIpv4 = input.public_net?.enable_ipv4 ?? true;
  const enableIpv6 = input.public_net?.enable_ipv6 ?? true;
  const ipv4 = enableIpv4
    ? createPrimaryIp(context, "ipv4", id, location)
    : null;
  const ipv6 = enableIpv6
    ? createPrimaryIp(context, "ipv6", id, location)
    : null;
  const price = serverType.prices.find(
    (entry) => entry.location === location.name,
  );
  const startAfterCreate = input.start_after_create ?? true;

  const server: RawServer = {
    id,
    name: input.name,
    status: "initializing",
    created: engine.isoNow(),
    public_net: {
      ipv4: ipv4 && {
        id: ipv4.id,
        ip: ipv4.ip,
        blocked: false,
        dns_ptr: `static.${ipv4.ip}.clients.your-server.de`,
      },
      ipv6: ipv6 && { id: ipv6.id, ip: ipv6.ip, blocked: false, dns_ptr: [] },
      floating_ips: [],
      firewalls: (input.firewalls ?? []).map(({ firewall }) => ({
        id: firewall,
        status: "applied" as const,
      })),
    },
    private_net: links.networks.map(({ network, ip }) => ({
      network: network.id,
      ip,
      alias_ips: [],
      mac_address: "86:00:00:00:00:01",
    })),
    server_type: structuredClone(serverType),
    location: structuredClone(location),
    image: structuredClone(image),
    iso: null,
    rescue_enabled: false,
    locked: false,
    backup_window: null,
    outgoing_traffic: 0,
    ingoing_traffic: 0,
    included_traffic: price?.included_traffic ?? null,
    protection: { delete: false, rebuild: false },
    labels: input.labels ?? {},
    volumes: links.volumes.map((volume) => volume.id),
    load_balancers: [],
    primary_disk_size: serverType.disk,
    placement_group: links.placementGroup
      ? structuredClone(links.placementGroup)
      : null,
  };
  engine.state.servers.push(server);
  // Hetzner lists the new server on everything it joins at once.
  for (const { network } of links.networks) network.servers.push(id);
  for (const firewall of links.firewalls) {
    firewall.applied_to.push({ type: "server", server: { id } });
  }
  for (const volume of links.volumes) {
    volume.server = id;
    volume.assignee = { id, type: "server" };
  }
  links.placementGroup?.servers.push(id);

  const action = engine.startAction(
    "create_server",
    [{ id, type: "server" }],
    () => {
      server.status = startAfterCreate ? "running" : "off";
    },
  );
  return ok(
    {
      server: structuredClone(server),
      action,
      next_actions: [],
      root_password: sshKeys.length === 0 ? "fake-root-password" : null,
    },
    201,
  );
}

// Checks the networks, firewalls, volumes and placement group of a new server. A Reply when one is invalid.
function resolveLinks(
  context: RouteContext,
  input: z.infer<typeof createServerBody>,
  location: { name: string; network_zone: string },
) {
  const { state } = context.engine;
  const networks: { network: RawNetwork; ip: string }[] = [];
  for (const networkId of input.networks ?? []) {
    const network = state.networks.find((entry) => entry.id === networkId);
    if (!network) return invalidInput("networks", "network not found");
    const subnet = network.subnets.find(
      (entry) => entry.network_zone === location.network_zone,
    );
    if (!subnet?.ip_range) {
      return invalidInput(
        "networks",
        "network has no subnet in the server's network zone",
      );
    }
    const taken = networks.map((entry) => entry.ip);
    const ip = freeAddress(network, subnet.ip_range, state.servers);
    if (ip === undefined || taken.includes(ip)) {
      return fail(409, "conflict", "no free ip in subnet");
    }
    networks.push({ network, ip });
  }
  const firewalls = [];
  for (const { firewall: firewallId } of input.firewalls ?? []) {
    const firewall = state.firewalls.find((entry) => entry.id === firewallId);
    if (!firewall) return invalidInput("firewalls", "firewall not found");
    firewalls.push(firewall);
  }
  const volumes = [];
  for (const volumeId of input.volumes ?? []) {
    const volume = state.volumes.find((entry) => entry.id === volumeId);
    if (!volume) return invalidInput("volumes", "volume not found");
    if (volume.server !== null) {
      return fail(409, "conflict", "volume is already attached to a server");
    }
    if (volume.location.name !== location.name) {
      return invalidInput("volumes", "volume is in another location");
    }
    volumes.push(volume);
  }
  let placementGroup = null;
  if (input.placement_group !== undefined) {
    placementGroup =
      state.placementGroups.find(
        (entry) => entry.id === input.placement_group,
      ) ?? null;
    if (!placementGroup) {
      return invalidInput("placement_group", "placement group not found");
    }
  }
  return { networks, firewalls, volumes, placementGroup };
}

// Hetzner drops a deleted server from everything it was linked to. Primary IPs with auto_delete go with it.
function removeServer(context: RouteContext, server: RawServer) {
  const { state } = context.engine;
  const id = server.id;
  state.servers = state.servers.filter((entry) => entry.id !== id);
  state.primaryIps = state.primaryIps.filter(
    (ip) => !(ip.assignee_id === id && ip.auto_delete),
  );
  for (const ip of state.primaryIps) {
    if (ip.assignee_id === id) ip.assignee_id = null;
  }
  for (const ip of state.floatingIps) {
    if (ip.server === id) ip.server = null;
  }
  for (const network of state.networks) {
    network.servers = network.servers.filter((entry) => entry !== id);
  }
  for (const firewall of state.firewalls) {
    firewall.applied_to = firewall.applied_to.filter(
      (target) => !(target.type === "server" && target.server?.id === id),
    );
  }
  for (const volume of state.volumes) {
    if (volume.server !== id) continue;
    volume.server = null;
    volume.assignee = null;
  }
  for (const group of state.placementGroups) {
    group.servers = group.servers.filter((entry) => entry !== id);
  }
}

function createPrimaryIp(
  context: RouteContext,
  type: "ipv4" | "ipv6",
  serverId: number,
  location: RawPrimaryIp["location"],
): RawPrimaryIp {
  const id = context.engine.nextId();
  const ip =
    type === "ipv4"
      ? `198.51.100.${id % 250}`
      : `2001:db8:${(id % 65_000).toString(16)}::/64`;
  const primaryIp: RawPrimaryIp = {
    id,
    name: `primary_ip-${id}`,
    labels: {},
    created: context.engine.isoNow(),
    blocked: false,
    location: structuredClone(location),
    ip,
    dns_ptr: [],
    protection: { delete: false },
    type,
    auto_delete: true,
    assignee_type: "server",
    assignee_id: serverId,
  };
  context.engine.state.primaryIps.push(primaryIp);
  return primaryIp;
}

// Synthetic series. Hetzner returns at most about 500 points per series.
function metrics(context: RouteContext): Reply {
  const types = context.query.getAll("type");
  const start = Date.parse(context.query.get("start") ?? "");
  const end = Date.parse(context.query.get("end") ?? "");
  if (types.length === 0) return invalidInput("type", "is required");
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return invalidInput("start", "start and end must be a valid time range");
  }
  const rangeSeconds = (end - start) / 1000;
  const requestedStep = Number(context.query.get("step") ?? "0");
  const step = Math.max(Math.ceil(rangeSeconds / 500), requestedStep || 60, 1);
  const times: number[] = [];
  for (let time = Math.floor(start / 1000); time <= end / 1000; time += step) {
    times.push(time);
  }
  const wave = (scale: number, offset: number) =>
    times.map((time): [number, string] => [
      time,
      (offset + (scale * (1 + Math.sin(time / 900))) / 2).toFixed(3),
    ]);

  const series: Record<string, { values: [number, string][] }> = {};
  if (types.includes("cpu")) series.cpu = { values: wave(40, 5) };
  if (types.includes("disk")) {
    series["disk.0.iops.read"] = { values: wave(50, 1) };
    series["disk.0.iops.write"] = { values: wave(120, 4) };
    series["disk.0.bandwidth.read"] = { values: wave(400_000, 1000) };
    series["disk.0.bandwidth.write"] = { values: wave(900_000, 4000) };
  }
  if (types.includes("network")) {
    series["network.0.pps.in"] = { values: wave(300, 10) };
    series["network.0.pps.out"] = { values: wave(200, 10) };
    series["network.0.bandwidth.in"] = { values: wave(250_000, 2000) };
    series["network.0.bandwidth.out"] = { values: wave(150_000, 2000) };
  }
  return ok({
    metrics: {
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      step,
      time_series: series,
    },
  });
}
