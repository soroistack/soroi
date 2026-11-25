import type { z } from "zod/v4";
import type { quoteServer } from "~/features/billing/server/service";
import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type {
  OperationContext,
  WorkspaceRow,
} from "~/features/operations/server/define-operation";
import type { ServerCatalog } from "~/features/servers/server/catalog";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import type { Server } from "~/providers/hetzner/resources/servers";
import { TRPCError } from "@trpc/server";
import { formatCents } from "~/features/billing/format-money";
import {
  callHetzner,
  defaultCloudDeps,
  ensureSystemFirewall,
  finishActions,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  refreshServerLinks,
  relinkResource,
  requireWorkspaceCloud,
  toHetznerName,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  DEFAULT_FIREWALL_NAME,
  MAX_TENANT_FIREWALLS_PER_SERVER,
  WEB_FIREWALL_NAME,
} from "~/features/firewalls/firewalls";
import {
  ensureDefaultFirewall,
  ensureWebFirewall,
  findDefaultFirewall,
  findWebFirewall,
  hasDefaultRules,
} from "~/features/firewalls/server/service";
import { findLocation } from "~/features/locations/locations";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { findAdoptionTarget } from "~/features/servers/server/adopt-server";
import {
  defaultServerCatalog,
  findServerType,
  findSystemImage,
} from "~/features/servers/server/catalog";
import { ownServerData } from "~/features/servers/server/own-server";
import {
  primaryIpIdOf,
  refForQuoteLine,
  serverUsageRefs,
} from "~/features/servers/server/usage-refs";
import {
  addOwnServerInput,
  isOwnServer,
  createServerInput,
  DESTRUCTIVE_POWER_COMMANDS,
  POWER_COMMAND_LABELS,
  powerServerInput,
  rebuildServerInput,
  renameServerInput,
  resizeServerInput,
  serverIdInput,
} from "~/features/servers/servers";
import { generateToken, hashToken } from "~/platform/encryption";
import { hasHetznerCode } from "~/providers/hetzner/errors";
import { isOrderableIn } from "~/providers/hetzner/resources/server-types";

export interface ServerDeps extends CloudDeps {
  // Price list for quotes. Tests pass one backed by the fake API.
  pricing?: Parameters<typeof quoteServer>[1];
  catalog?: ServerCatalog;
  // Waits for Hetzner actions. Tests pass a manual clock.
  clock?: Clock;
  // Renders the app server cloud-init. Tests pass a stand-in.
  prepareAppServer?: (input: {
    server: { memoryGb: number; cores: number };
  }) => Promise<{ userData: string; bootstrapTokenHash: string }>;
}

// The apps feature reads the env and renders cloud-init. The operation registry imports this file.
const apps = () => import("~/features/apps/server/service");

// Billing reads the server env, and the operation registry imports this file.
const billing = () => import("~/features/billing/server/service");

const SERVER_NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Server not found." });

function cityOf(location: string) {
  return findLocation(location)?.city ?? location;
}

function specsOf(type: { cores: number; memoryGb: number; diskGb: number }) {
  return `${type.cores} vCPU, ${type.memoryGb} GB RAM, ${type.diskGb} GB disk`;
}

function perMonth(cents: number) {
  return `${formatCents(cents)} per month, billed hourly. Prices exclude VAT.`;
}

function subjectOf(server: { id: string; name: string }) {
  return { type: "server" as const, id: server.id, label: server.name };
}

async function requireServer(db: DbOrTx, workspaceId: string, id: string) {
  const server = await getResource(db, workspaceId, "server", id);
  if (!server) throw SERVER_NOT_FOUND();
  return server;
}

// A server Dokkr launched. Own servers have no cloud API for power, disks or backups.
async function requireCloudServer(db: DbOrTx, workspaceId: string, id: string) {
  const server = await requireServer(db, workspaceId, id);
  if (isOwnServer(server.data)) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Dokkr does not control the hardware of "${server.name}". Use your provider's console for that.`,
    });
  }
  return server;
}

// The live server from Hetzner. The mirror can lag behind power changes.
async function liveServer(
  db: DbOrTx,
  row: CloudResourceRow<"server">,
  deps: ServerDeps,
) {
  const provider = await getResourceProvider(db, row, deps);
  const server = await provider.getServer(Number(row.hetznerId));
  if (!server) throw SERVER_NOT_FOUND();
  return { provider, server };
}

// The server's price as it runs now, with any planned change applied.
async function quoteOf(
  server: Server,
  deps: ServerDeps,
  change: Partial<Parameters<typeof quoteServer>[0]> = {},
) {
  const { quoteServer, serverQuoteInput } = await billing();
  return quoteServer({ ...serverQuoteInput(server), ...change }, deps.pricing);
}

async function assertNameFree(
  db: DbOrTx,
  workspaceId: string,
  name: string,
  exceptId?: string,
) {
  const servers = await listResources(db, workspaceId, "server");
  if (
    servers.some((server) => server.name === name && server.id !== exceptId)
  ) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A server named "${name}" already exists. Choose another name.`,
    });
  }
}

async function requireOwned<
  K extends
    | "ssh_key"
    | "network"
    | "firewall"
    | "placement_group"
    | "volume"
    | "image",
>(db: DbOrTx, workspaceId: string, kind: K, id: string, what: string) {
  const row = await getResource(db, workspaceId, kind, id);
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });
  }
  return row;
}

type CreateInput = z.output<typeof createServerInput>;

// Checks everything a new server refers to. Plan and execute both run it.
async function resolveCreate(
  ctx: { db: DbOrTx; workspace: WorkspaceRow },
  input: CreateInput,
  deps: ServerDeps,
) {
  const { db, workspace } = ctx;
  await assertNameFree(db, workspace.id, input.name);
  const unique = (ids: string[] | undefined) => [...new Set(ids ?? [])];

  const sshKeys = await Promise.all(
    unique(input.sshKeyIds).map((id) =>
      requireOwned(db, workspace.id, "ssh_key", id, "SSH key"),
    ),
  );
  const network = input.networkId
    ? await requireOwned(
        db,
        workspace.id,
        "network",
        input.networkId,
        "Network",
      )
    : null;
  const firewalls = await Promise.all(
    unique(input.firewallIds).map((id) =>
      requireOwned(db, workspace.id, "firewall", id, "Firewall"),
    ),
  );
  const placementGroup = input.placementGroupId
    ? await requireOwned(
        db,
        workspace.id,
        "placement_group",
        input.placementGroupId,
        "Placement group",
      )
    : null;
  const volumes = await Promise.all(
    unique(input.volumeIds).map((id) =>
      requireOwned(db, workspace.id, "volume", id, "Volume"),
    ),
  );
  for (const volume of volumes) {
    if (volume.data.location !== input.location) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Volume "${volume.name}" is in ${cityOf(volume.data.location)}. A server can only use volumes in its own location.`,
      });
    }
    if (volume.data.assignee) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Volume "${volume.name}" is attached to another server. Detach it first.`,
      });
    }
  }
  if (!input.publicIpv4 && !input.publicIpv6 && !network) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        "A server needs a public IP or a private network. Turn on IPv4 or IPv6, or pick a network.",
    });
  }

  const catalog = await (deps.catalog ?? defaultServerCatalog).get(
    db,
    workspace,
  );
  const serverType = findServerType(catalog, input.serverType);
  if (!serverType) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Unknown server type "${input.serverType}".`,
    });
  }
  if (!isOrderableIn(serverType, input.location)) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `${serverType.name.toUpperCase()} is not available in ${cityOf(input.location)} right now. Pick another location or server type.`,
    });
  }
  const boot = await resolveBootSource(
    db,
    workspace.id,
    input,
    serverType,
    catalog,
  );
  // No firewall picked: the workspace's "default" firewall keeps SSH open. Null until Dokkr creates it.
  const defaultFirewall =
    firewalls.length === 0 ? await findDefaultFirewall(db, workspace.id) : null;
  // App servers also get the "web" firewall. Null until Dokkr creates it.
  const webFirewall = input.appServer
    ? await findWebFirewall(db, workspace.id)
    : null;
  if (input.appServer) {
    if (serverType.architecture !== "x86") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "App servers run on x86 server types only. Pick an x86 type, e.g. CX23.",
      });
    }
    const webPicked =
      webFirewall !== null &&
      firewalls.some((firewall) => firewall.id === webFirewall.id);
    if (
      firewalls.length > 0 &&
      !webPicked &&
      firewalls.length >= MAX_TENANT_FIREWALLS_PER_SERVER
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `An app server needs the "${WEB_FIREWALL_NAME}" firewall. Pick at most ${MAX_TENANT_FIREWALLS_PER_SERVER - 1} other firewalls.`,
      });
    }
  }
  const { quoteServer } = await billing();
  const quote = await quoteServer(
    {
      serverType: serverType.name,
      location: input.location,
      primaryIpv4: input.publicIpv4,
      primaryIpv6: input.publicIpv6,
      backups: input.backups,
    },
    deps.pricing,
  );
  return {
    sshKeys,
    network,
    firewalls,
    placementGroup,
    volumes,
    serverType,
    boot,
    defaultFirewall,
    webFirewall,
    quote,
  };
}

// A system image by name, or one of the workspace's snapshots. Both must fit the server type.
async function resolveBootSource(
  db: DbOrTx,
  workspaceId: string,
  input: CreateInput,
  serverType: {
    name: string;
    architecture: Server["serverType"]["architecture"];
    diskGb: number;
  },
  catalog: Awaited<ReturnType<ServerCatalog["get"]>>,
) {
  const arch = serverType.architecture === "arm" ? "Arm" : "x86";
  if (input.snapshotId) {
    const snapshot = await requireOwned(
      db,
      workspaceId,
      "image",
      input.snapshotId,
      "Snapshot",
    );
    if (
      snapshot.data.type !== "snapshot" ||
      snapshot.data.status !== "available"
    ) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `Snapshot "${snapshot.name}" is not ready to boot from.`,
      });
    }
    if (snapshot.data.architecture !== serverType.architecture) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Snapshot "${snapshot.name}" is for ${snapshot.data.architecture === "arm" ? "Arm" : "x86"} servers. ${serverType.name.toUpperCase()} is ${arch}.`,
      });
    }
    if (snapshot.data.diskSizeGb > serverType.diskGb) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Snapshot "${snapshot.name}" needs a ${snapshot.data.diskSizeGb} GB disk. ${serverType.name.toUpperCase()} has ${serverType.diskGb} GB. Pick a larger server type.`,
      });
    }
    return {
      kind: "snapshot" as const,
      snapshot,
      hetznerImage: snapshot.hetznerId,
      effect: `Boot from snapshot "${snapshot.name}" (${snapshot.data.diskSizeGb} GB disk)`,
    };
  }
  const name = input.image ?? "";
  const image = findSystemImage(catalog, name, serverType.architecture);
  if (!image) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Image "${name}" is not available for ${arch} servers.`,
    });
  }
  return {
    kind: "system" as const,
    snapshot: null,
    hetznerImage: image.name ?? String(image.id),
    effect: `Install ${image.description} (${image.name ?? image.id})`,
  };
}

const DEFAULT_INBOUND = `Inbound: SSH (22) and ping open via firewall "${DEFAULT_FIREWALL_NAME}". Change it in Firewalls.`;

function firewallEffects(resolved: Awaited<ReturnType<typeof resolveCreate>>) {
  if (resolved.firewalls.length > 0) {
    return [
      `Apply firewalls ${names(resolved.firewalls)}. Inbound traffic is allowed only where their rules allow it.`,
    ];
  }
  const existing = resolved.defaultFirewall;
  if (!existing) {
    return [
      `Create firewall "${DEFAULT_FIREWALL_NAME}" that allows SSH (22) and ping from anywhere`,
      DEFAULT_INBOUND,
    ];
  }
  return [
    hasDefaultRules(existing)
      ? DEFAULT_INBOUND
      : `Inbound: only what firewall "${DEFAULT_FIREWALL_NAME}" allows (${existing.data.rules.length} rules). Change it in Firewalls.`,
  ];
}

function names(rows: { name: string }[]) {
  return rows.map((row) => `"${row.name}"`).join(", ");
}

function createEffects(
  input: CreateInput,
  resolved: Awaited<ReturnType<typeof resolveCreate>>,
) {
  const { serverType, boot, quote } = resolved;
  const backupLine = quote.lines.find((line) => line.kind === "server_backup");
  const ips = [input.publicIpv4 && "IPv4", input.publicIpv6 && "IPv6"].filter(
    Boolean,
  );
  return [
    `Launch server "${input.name}": ${serverType.name.toUpperCase()} (${specsOf(serverType)}) in ${cityOf(input.location)} (${input.location})`,
    boot.effect,
    `Add SSH ${resolved.sshKeys.length === 1 ? "key" : "keys"} ${names(resolved.sshKeys)}. Dokkr sets no root password.`,
    ips.length > 0
      ? `Assign a public ${ips.join(" and ")} address`
      : "No public IP. The server is reachable only in its private network.",
    backupLine
      ? `Turn on daily backups for ${formatCents(backupLine.monthlyCents)} per month`
      : "No backups",
    ...(resolved.network
      ? [`Attach to private network "${resolved.network.name}"`]
      : []),
    ...firewallEffects(resolved),
    ...(input.appServer
      ? [
          "Set it up as an app server: Docker, Caddy with automatic HTTPS, and the Dokkr agent that deploys apps",
          resolved.webFirewall
            ? `Open HTTP (80) and HTTPS (443) with firewall "${WEB_FIREWALL_NAME}"`
            : `Create firewall "${WEB_FIREWALL_NAME}" that opens HTTP (80) and HTTPS (443) to anyone, and apply it`,
        ]
      : []),
    "Apply Dokkr's egress firewall, which blocks outbound mail on TCP 25 and 465",
    ...(resolved.volumes.length > 0
      ? [`Attach volumes ${names(resolved.volumes)}`]
      : []),
    ...(resolved.placementGroup
      ? [`Place in placement group "${resolved.placementGroup.name}"`]
      : []),
    `Costs ${perMonth(quote.monthlyCents)}`,
  ];
}

// The engine stores plan output as JSON, so quote lines keep only plain fields.
function costOf(quote: { lines: { label: string; monthlyCents: number }[] }) {
  return {
    lines: quote.lines.map((line) => ({
      label: line.label,
      monthlyCents: line.monthlyCents,
    })),
    monthlyCents: quote.lines.reduce((sum, line) => sum + line.monthlyCents, 0),
  };
}

function trackAll(
  ctx: {
    trackActions: (
      projectId: string,
      actions: { id: number; command: string }[],
    ) => Promise<void>;
  },
  projectId: string,
  actions: { id: number; command: string }[],
) {
  return ctx.trackActions(
    projectId,
    actions.map((action) => ({ id: action.id, command: action.command })),
  );
}

// The own server, the cloud server Dokkr takes it over as, and what that changes. Plan and
// execute both run it.
async function resolveAdopt(
  ctx: { db: DbOrTx; workspace: WorkspaceRow },
  id: string,
  deps: ServerDeps,
) {
  const { db, workspace } = ctx;
  const own = await requireServer(db, workspace.id, id);
  const target = await findAdoptionTarget(db, workspace, own, deps);
  if (!target.ok) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: target.message,
    });
  }
  const appServer = await (
    await apps()
  ).findAppServer(db, workspace.id, own.id);
  if (!appServer?.agentTokenHash) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `The Dokkr agent on "${own.name}" has not connected yet.`,
    });
  }
  return {
    own,
    server: target.server,
    projectId: target.projectId,
    defaultFirewall: await findDefaultFirewall(db, workspace.id),
    webFirewall: await findWebFirewall(db, workspace.id),
    quote: await quoteOf(target.server, deps),
  };
}

function adoptEffects(
  workspaceId: string,
  resolved: Awaited<ReturnType<typeof resolveAdopt>>,
) {
  const { own, server, defaultFirewall, webFirewall, quote } = resolved;
  const rules = (count: number) => `${count} ${count === 1 ? "rule" : "rules"}`;
  return [
    `Take over cloud server "${server.name}" (${server.serverType.name.toUpperCase()}, ${specsOf(server.serverType)}, ${cityOf(server.location)}) as "${own.name}". Dokkr manages its firewalls, backups and size from now on.`,
    "Apps keep running. The Dokkr agent, its token and its queued commands stay as they are.",
    `Rename the cloud server to "${toHetznerName(workspaceId, own.name)}" and label it as Dokkr's. The hostname inside the server does not change.`,
    defaultFirewall === null
      ? `Create firewall "${DEFAULT_FIREWALL_NAME}" that allows SSH (22) and ping from anywhere, and apply it`
      : hasDefaultRules(defaultFirewall)
        ? `Apply firewall "${DEFAULT_FIREWALL_NAME}": SSH (22) and ping in`
        : `Apply firewall "${DEFAULT_FIREWALL_NAME}" (${rules(defaultFirewall.data.rules.length)}). Check that it still allows SSH (22).`,
    webFirewall === null
      ? `Create firewall "${WEB_FIREWALL_NAME}" that opens HTTP (80) and HTTPS (443) to anyone, and apply it`
      : `Apply firewall "${WEB_FIREWALL_NAME}" (${rules(webFirewall.data.rules.length)}) for HTTP (80) and HTTPS (443)`,
    "Apply Dokkr's egress firewall, which blocks outbound mail on TCP 25 and 465",
    "Then the cloud drops all other inbound traffic, also ports that the server's own firewall opens.",
    `Costs ${perMonth(quote.monthlyCents)}`,
  ];
}

const POWER_EFFECTS = {
  poweron: (name: string) => [`Power on server "${name}"`],
  shutdown: (name: string) => [
    `Ask the operating system of "${name}" to shut down`,
    "The server keeps its disk, IPs and price. Billing continues while it is off.",
  ],
  reboot: (name: string) => [`Ask the operating system of "${name}" to reboot`],
  reset: (name: string) => [
    `Reset "${name}" at once, like pressing the reset button`,
    "Data that is not yet written to disk is lost.",
  ],
  poweroff: (name: string) => [
    `Cut the power to "${name}" at once`,
    "Data that is not yet written to disk is lost. Billing continues while the server is off.",
  ],
} as const;

// Tests pass deps with a fake Hetzner. The registry uses the default.
export function createServerOperations(deps: ServerDeps = defaultCloudDeps) {
  const create = defineOperation({
    name: "server.create",
    description:
      "Launches a cloud server in a location with a server type, a system image and at least one of the workspace's SSH keys. Paid: the plan shows the monthly price. Use list_server_options for valid types, images and prices. Set appServer to true when apps will run on it (create_app needs an app server).",
    input: createServerInput,
    plan: async ({ db, workspace }, input) => {
      const resolved = await resolveCreate({ db, workspace }, input, deps);
      return {
        summary: `Launch server "${input.name}"`,
        effects: createEffects(input, resolved),
        destructive: false,
        paid: true,
        cost: costOf(resolved.quote),
        quota: {
          servers: 1,
          serverType: resolved.serverType.name,
          primaryIpv4: input.publicIpv4 ? 1 : 0,
        },
        subject: { type: "server", id: null, label: input.name },
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const resolved = await resolveCreate(ctx, input, deps);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      const picked =
        resolved.firewalls.length > 0
          ? resolved.firewalls
          : [await ensureDefaultFirewall(db, workspace.id, cloud)];
      const web = input.appServer
        ? await ensureWebFirewall(db, workspace.id, cloud)
        : null;
      const firewalls =
        web && !picked.some((firewall) => firewall.id === web.id)
          ? [...picked, web]
          : picked;
      // The bootstrap token exists only in this user data. Dokkr keeps its hash.
      const appServer = input.appServer
        ? await (
            deps.prepareAppServer ??
            (async (prepareInput) =>
              (await apps()).prepareAppServer(prepareInput))
          )({
            server: {
              memoryGb: resolved.serverType.memoryGb,
              cores: resolved.serverType.cores,
            },
          })
        : null;
      const linked = [
        ...resolved.sshKeys,
        ...firewalls,
        ...(resolved.boot.snapshot ? [resolved.boot.snapshot] : []),
        ...resolved.volumes,
        ...(resolved.network ? [resolved.network] : []),
        ...(resolved.placementGroup ? [resolved.placementGroup] : []),
      ];
      if (linked.some((row) => row.hetznerProjectId !== cloud.projectId)) {
        throw new Error(
          `Workspace ${workspace.id} has resources outside project ${cloud.projectId}.`,
        );
      }
      const egress = await ensureSystemFirewall(db, cloud.projectId, deps);
      const created = await cloud.provider.createServer({
        name: cloud.toHetznerName(input.name),
        serverType: resolved.serverType.name,
        image: resolved.boot.hetznerImage,
        location: input.location,
        sshKeys: resolved.sshKeys.map((key) => key.hetznerId),
        userData: appServer?.userData ?? input.userData,
        labels: cloud.labels,
        networkIds: resolved.network
          ? [Number(resolved.network.hetznerId)]
          : [],
        firewallIds: [
          egress.firewallId,
          ...firewalls.map((firewall) => Number(firewall.hetznerId)),
        ],
        volumeIds: resolved.volumes.map((volume) => Number(volume.hetznerId)),
        placementGroupId: resolved.placementGroup
          ? Number(resolved.placementGroup.hetznerId)
          : undefined,
        startAfterCreate: true,
        publicNet: {
          enableIpv4: input.publicIpv4,
          enableIpv6: input.publicIpv6,
        },
      });
      // Hetzner returns a root password only without SSH keys. Dokkr always sends keys and never keeps it.
      const server = created.server;
      const createActions = [created.action, ...created.nextActions];
      await trackAll(ctx, cloud.projectId, createActions);
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "server",
        data: server,
        name: input.name,
      });
      if (appServer) {
        await (
          await apps()
        ).registerAppServer(db, {
          workspaceId: workspace.id,
          serverResourceId: row.id,
          bootstrapTokenHash: appServer.bootstrapTokenHash,
          now: new Date(),
        });
      }

      const { openUsage } = await billing();
      const refs = serverUsageRefs(cloud.projectId, server);
      const billedNow = resolved.quote.lines.filter(
        (line) => line.kind !== "server_backup",
      );
      for (const line of billedNow) {
        const resourceRef = refForQuoteLine(refs, line.kind);
        if (!resourceRef) continue;
        await openUsage(db, { workspaceId: workspace.id, resourceRef, line });
      }

      // The server exists and bills now. A failed read below must not fail the launch.
      try {
        for (const family of ["ipv4", "ipv6"] as const) {
          const ipId = primaryIpIdOf(server, family);
          if (ipId === null) continue;
          const ip = await cloud.provider.getPrimaryIp(ipId);
          if (!ip) continue;
          await recordResource(db, {
            workspaceId: workspace.id,
            projectId: cloud.projectId,
            kind: "primary_ip",
            data: ip,
          });
        }
        await refreshServerLinks(db, cloud.provider, {
          workspaceId: workspace.id,
          projectId: cloud.projectId,
          servers: [server],
        });
      } catch (error) {
        console.error(
          `Server ${row.id} launched. The mirror sync records its IPs and links later.`,
          error,
        );
      }

      const backupLine = resolved.quote.lines.find(
        (line) => line.kind === "server_backup",
      );
      if (backupLine) {
        // Hetzner enables backups only after the create actions finish.
        try {
          for (const action of createActions) {
            await cloud.provider.waitForAction(action.id, {
              clock: deps.clock,
            });
          }
          const action = await cloud.provider.setBackups(server.id, true);
          await trackAll(ctx, cloud.projectId, [action]);
        } catch (error) {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: `Server "${input.name}" is launching, but Dokkr could not turn on backups. Turn them on from the server page.`,
            cause: error,
          });
        }
        await openUsage(db, {
          workspaceId: workspace.id,
          resourceRef: refs.backup,
          line: backupLine,
        });
      }

      return {
        id: row.id,
        name: row.name,
        ipv4: server.ipv4,
        ipv6: server.ipv6,
        appServer: appServer !== null,
      };
    },
  });

  const power = defineOperation({
    name: "server.power",
    description:
      "Powers a server on, shuts it down or reboots it through the operating system, or cuts the power (poweroff) or resets it at once. poweroff and reset can lose unsaved data and need approval. A server that is off is still billed.",
    input: powerServerInput,
    plan: async ({ db, workspace }, input) => {
      const server = await requireCloudServer(db, workspace.id, input.id);
      return {
        summary: `${POWER_COMMAND_LABELS[input.command]} server "${server.name}"`,
        effects: [...POWER_EFFECTS[input.command](server.name)],
        destructive: DESTRUCTIVE_POWER_COMMANDS.includes(input.command),
        paid: false,
        cost: FREE,
        subject: subjectOf(server),
      };
    },
    execute: async (ctx, input) => {
      const server = await requireCloudServer(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      const provider = await getResourceProvider(ctx.db, server, deps);
      const action = await provider.runPowerCommand(
        Number(server.hetznerId),
        input.command,
      );
      await trackAll(ctx, server.hetznerProjectId, [action]);
      return { id: server.id, name: server.name, command: input.command };
    },
  });

  const rebuild = defineOperation({
    name: "server.rebuild",
    description:
      "Erases a server's disk and installs a fresh system image. Every file on the server's disk is lost. Volumes keep their data. Needs approval.",
    input: rebuildServerInput,
    plan: async ({ db, workspace }, input) => {
      const server = await requireCloudServer(db, workspace.id, input.id);
      const image = await requireImage({ db, workspace }, server, input.image);
      return {
        summary: `Rebuild server "${server.name}" with ${image.description}`,
        effects: [
          `Erase the disk of "${server.name}" and install ${image.description} (${image.name ?? image.id})`,
          "Every file on the server's disk is lost. Attached volumes keep their data.",
          "The server keeps its IPs and its price.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(server),
      };
    },
    execute: async (ctx, input) => {
      const server = await requireCloudServer(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      const image = await requireImage(ctx, server, input.image);
      const provider = await getResourceProvider(ctx.db, server, deps);
      // A root password comes back only for servers without SSH keys. Dokkr drops it.
      const { action } = await provider.rebuildServer(
        Number(server.hetznerId),
        { image: image.name ?? String(image.id) },
      );
      await trackAll(ctx, server.hetznerProjectId, [action]);
      return { id: server.id, name: server.name, image: image.name };
    },
  });

  async function requireImage(
    ctx: { db: DbOrTx; workspace: WorkspaceRow },
    server: CloudResourceRow<"server">,
    nameOrId: string,
  ) {
    const catalog = await (deps.catalog ?? defaultServerCatalog).get(
      ctx.db,
      ctx.workspace,
    );
    const image = findSystemImage(
      catalog,
      nameOrId,
      server.data.serverType.architecture,
    );
    if (!image) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Image "${nameOrId}" is not available for this server.`,
      });
    }
    return image;
  }

  // Hetzner changes the type only while the server is off. Dokkr asks for that instead of cutting the power.
  async function resolveResize(
    ctx: OperationContext,
    input: z.output<typeof resizeServerInput>,
  ) {
    const row = await requireCloudServer(ctx.db, ctx.workspace.id, input.id);
    const { provider, server } = await liveServer(ctx.db, row, deps);
    if (server.status !== "off") {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `Shut down "${row.name}" first. The server type changes only while the server is off.`,
      });
    }
    const catalog = await (deps.catalog ?? defaultServerCatalog).get(
      ctx.db,
      ctx.workspace,
    );
    const target = findServerType(catalog, input.serverType);
    if (!target) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `Unknown server type "${input.serverType}".`,
      });
    }
    if (target.name === server.serverType.name) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `"${row.name}" is already a ${target.name.toUpperCase()}.`,
      });
    }
    if (target.architecture !== server.serverType.architecture) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "A server cannot move between x86 and Arm. Pick a type with the same architecture.",
      });
    }
    if (!isOrderableIn(target, server.location)) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: `${target.name.toUpperCase()} is not available in ${cityOf(server.location)} right now.`,
      });
    }
    if (target.diskGb < server.primaryDiskGb) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `${target.name.toUpperCase()} has a ${target.diskGb} GB disk. "${row.name}" has a ${server.primaryDiskGb} GB disk, so it can only move to types with at least that much.`,
      });
    }
    const quote = await quoteOf(server, deps, { serverType: target.name });
    return { row, provider, server, target, quote };
  }

  const resize = defineOperation({
    name: "server.resize",
    description:
      "Changes a server's type (vCPU, RAM, disk). The server must be shut down first. Set upgradeDisk to grow the disk, which blocks later moves to smaller types. Paid: the plan shows the new monthly price.",
    input: resizeServerInput,
    plan: async (ctx, input) => {
      const { row, server, target, quote } = await resolveResize(ctx, input);
      let before: number | null = null;
      try {
        before = (await quoteOf(server, deps)).monthlyCents;
      } catch {
        before = null;
      }
      return {
        summary: `Resize server "${row.name}" to ${target.name.toUpperCase()}`,
        effects: [
          `Change "${row.name}" from ${server.serverType.name.toUpperCase()} (${specsOf(server.serverType)}) to ${target.name.toUpperCase()} (${specsOf(target)})`,
          input.upgradeDisk
            ? `Grow the disk to ${target.diskGb} GB. "${row.name}" can never move back to a type with a smaller disk.`
            : `Keep the ${server.primaryDiskGb} GB disk, so the server can move back to a smaller type later.`,
          "The server stays off. Power it on when the change is done.",
          `Costs ${perMonth(quote.monthlyCents)}${before === null ? "" : ` Now ${formatCents(before)}.`}`,
        ],
        destructive: false,
        paid: true,
        cost: costOf(quote),
        quota: { serverType: target.name },
        subject: subjectOf(row),
      };
    },
    execute: async (ctx, input) => {
      const { row, provider, server, target, quote } = await resolveResize(
        ctx,
        input,
      );
      const action = await provider.changeServerType(server.id, {
        serverType: target.name,
        upgradeDisk: input.upgradeDisk,
      });
      await trackAll(ctx, row.hetznerProjectId, [action]);
      const { changeUsage } = await billing();
      const refs = serverUsageRefs(row.hetznerProjectId, server);
      for (const line of quote.lines) {
        if (line.kind !== "server" && line.kind !== "server_backup") continue;
        const resourceRef = refForQuoteLine(refs, line.kind);
        if (!resourceRef) continue;
        await changeUsage(ctx.db, {
          workspaceId: ctx.workspace.id,
          resourceRef,
          line,
        });
      }
      return { id: row.id, name: row.name, serverType: target.name };
    },
  });

  const rename = defineOperation({
    name: "server.rename",
    description: "Renames a server. Free.",
    input: renameServerInput,
    plan: async ({ db, workspace }, input) => {
      const server = await requireServer(db, workspace.id, input.id);
      await assertNameFree(db, workspace.id, input.name, server.id);
      return {
        summary: `Rename server "${server.name}" to "${input.name}"`,
        effects: [`Rename server "${server.name}" to "${input.name}"`],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(server),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const server = await requireServer(db, workspace.id, input.id);
      await assertNameFree(db, workspace.id, input.name, server.id);
      // An own server has no cloud name. Only Dokkr's record changes.
      const updated = isOwnServer(server.data)
        ? { ...server.data, name: input.name }
        : await (
            await getResourceProvider(db, server, deps)
          ).updateServer(Number(server.hetznerId), {
            name: toHetznerName(workspace.id, input.name),
          });
      await updateResourceData(db, {
        id: server.id,
        kind: "server",
        data: updated,
        name: input.name,
      });
      return { id: server.id, name: input.name };
    },
  });

  async function backupQuote(server: Server) {
    const quote = await quoteOf(server, deps, { backups: true });
    const line = quote.lines.find((entry) => entry.kind === "server_backup");
    if (!line) throw new Error("The server quote has no backup line.");
    return line;
  }

  const enableBackups = defineOperation({
    name: "server.enable_backups",
    description:
      "Turns on daily backups for a server. The last 7 are kept. Paid: a percentage of the server price, shown in the plan.",
    input: serverIdInput,
    plan: async ({ db, workspace }, input) => {
      const server = await requireCloudServer(db, workspace.id, input.id);
      if (server.data.backupWindow !== null) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Backups are already on for "${server.name}".`,
        });
      }
      const line = await backupQuote(server.data);
      return {
        summary: `Turn on backups for "${server.name}"`,
        effects: [
          `Turn on daily backups for "${server.name}". The last 7 are kept.`,
          `Costs ${perMonth(line.monthlyCents)}`,
        ],
        destructive: false,
        paid: true,
        cost: costOf({ lines: [line] }),
        subject: subjectOf(server),
      };
    },
    execute: async (ctx, input) => {
      const server = await requireCloudServer(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      const line = await backupQuote(server.data);
      const provider = await getResourceProvider(ctx.db, server, deps);
      const action = await provider.setBackups(Number(server.hetznerId), true);
      await trackAll(ctx, server.hetznerProjectId, [action]);
      const { openUsage } = await billing();
      await openUsage(ctx.db, {
        workspaceId: ctx.workspace.id,
        resourceRef: serverUsageRefs(server.hetznerProjectId, server.data)
          .backup,
        line,
      });
      return { id: server.id, name: server.name, backups: true };
    },
  });

  const disableBackups = defineOperation({
    name: "server.disable_backups",
    description:
      "Turns off backups for a server and deletes all its existing backups. Needs approval.",
    input: serverIdInput,
    plan: async ({ db, workspace }, input) => {
      const server = await requireCloudServer(db, workspace.id, input.id);
      return {
        summary: `Turn off backups for "${server.name}"`,
        effects: [
          `Turn off backups for "${server.name}"`,
          "Every existing backup of this server is deleted. They cannot be restored.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(server),
      };
    },
    execute: async (ctx, input) => {
      const server = await requireCloudServer(
        ctx.db,
        ctx.workspace.id,
        input.id,
      );
      const provider = await getResourceProvider(ctx.db, server, deps);
      const action = await provider.setBackups(Number(server.hetznerId), false);
      await trackAll(ctx, server.hetznerProjectId, [action]);
      const { closeUsage } = await billing();
      await closeUsage(ctx.db, {
        workspaceId: ctx.workspace.id,
        resourceRef: serverUsageRefs(server.hetznerProjectId, server.data)
          .backup,
      });
      return { id: server.id, name: server.name, backups: false };
    },
  });

  // Hetzner deletes primary IPs with auto_delete together with the server. Others stay and keep billing.
  async function resolveDelete(db: DbOrTx, workspaceId: string, id: string) {
    const server = await requireServer(db, workspaceId, id);
    const hetznerId = Number(server.hetznerId);
    const [ips, volumes] = await Promise.all([
      listResources(db, workspaceId, "primary_ip"),
      listResources(db, workspaceId, "volume"),
    ]);
    const sameProject = (row: { hetznerProjectId: string }) =>
      row.hetznerProjectId === server.hetznerProjectId;
    const assignedIps = ips.filter(
      (ip) => sameProject(ip) && ip.data.assignee?.id === hetznerId,
    );
    return {
      server,
      releasedIps: assignedIps.filter((ip) => ip.data.autoDelete),
      keptIps: assignedIps.filter((ip) => !ip.data.autoDelete),
      volumes: volumes.filter(
        (volume) =>
          sameProject(volume) && volume.data.assignee?.id === hetznerId,
      ),
    };
  }

  const remove = defineOperation({
    name: "server.delete",
    description:
      "Deletes a server and erases its disk. Its primary IPs that are set to auto-delete go with it. Attached volumes are detached and kept. Needs approval.",
    input: serverIdInput,
    plan: async ({ db, workspace }, input) => {
      const own = await requireServer(db, workspace.id, input.id);
      if (isOwnServer(own.data)) {
        return {
          summary: `Remove server "${own.name}" from Dokkr`,
          effects: [
            `Remove "${own.name}" from Dokkr. The server itself keeps running at your provider.`,
            "Its Dokkr agent loses access, so Dokkr no longer deploys to it",
          ],
          destructive: true,
          paid: false,
          cost: FREE,
          subject: subjectOf(own),
        };
      }
      const { server, releasedIps, keptIps, volumes } = await resolveDelete(
        db,
        workspace.id,
        input.id,
      );
      let monthlyCents: number | null = null;
      try {
        monthlyCents = (await quoteOf(server.data, deps)).monthlyCents;
      } catch {
        monthlyCents = null;
      }
      const ipName = (ip: (typeof releasedIps)[number]) =>
        `${ip.data.type === "ipv4" ? "IPv4" : "IPv6"} ${ip.data.ip}`;
      return {
        summary: `Delete server "${server.name}"`,
        effects: [
          `Delete server "${server.name}" (${server.data.serverType.name.toUpperCase()}, ${cityOf(server.data.location)}) and erase its disk`,
          ...releasedIps.map(
            (ip) =>
              `Release primary ${ipName(ip)}. The address is gone for good.`,
          ),
          ...keptIps.map(
            (ip) =>
              `Keep primary ${ipName(ip)}. It stays in the workspace and is billed until you delete it.`,
          ),
          ...(server.data.backupWindow !== null
            ? [`Delete every backup of "${server.name}"`]
            : []),
          ...volumes.map(
            (volume) =>
              `Detach volume "${volume.name}" (${volume.data.sizeGb} GB). It keeps its data and is billed until you delete it.`,
          ),
          ...(monthlyCents === null
            ? []
            : [`Stops ${formatCents(monthlyCents)} per month of billing`]),
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(server),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const own = await requireServer(db, workspace.id, input.id);
      if (isOwnServer(own.data)) {
        await (
          await apps()
        ).revokeAppServer(db, {
          workspaceId: workspace.id,
          serverResourceId: own.id,
        });
        await markGone(db, own.id);
        return { id: own.id, name: own.name };
      }
      const { server, keptIps } = await resolveDelete(
        db,
        workspace.id,
        input.id,
      );
      const provider = await getResourceProvider(db, server, deps);
      let action = null;
      try {
        action = await provider.deleteServer(Number(server.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) throw error;
      }
      if (action) await trackAll(ctx, server.hetznerProjectId, [action]);

      const { closeUsage } = await billing();
      const refs = serverUsageRefs(server.hetznerProjectId, server.data);
      const keptIds = new Set(keptIps.map((ip) => ip.hetznerId));
      const closing = [refs.server, refs.backup];
      for (const family of ["ipv4", "ipv6"] as const) {
        const ipId = primaryIpIdOf(server.data, family);
        if (ipId !== null && keptIds.has(String(ipId))) continue;
        closing.push(family === "ipv4" ? refs.ipv4 : refs.ipv6);
      }
      for (const resourceRef of closing) {
        await closeUsage(db, { workspaceId: workspace.id, resourceRef });
      }

      const ips = await listResources(db, workspace.id, "primary_ip");
      for (const ip of ips) {
        const released =
          ip.hetznerProjectId === server.hetznerProjectId &&
          ip.data.assignee?.id === Number(server.hetznerId) &&
          !keptIds.has(ip.hetznerId);
        if (released) await markGone(db, ip.id);
      }
      await markGone(db, server.id);
      // Deleting takes seconds. Then the server's networks, firewalls and volumes list it no more.
      try {
        if (action) {
          await provider.waitForAction(action.id, { clock: deps.clock });
        }
        await refreshServerLinks(db, provider, {
          workspaceId: workspace.id,
          projectId: server.hetznerProjectId,
          servers: [server.data],
        });
      } catch (error) {
        console.error(
          `Server ${server.id} is deleted. The mirror sync refreshes its links later.`,
          error,
        );
      }
      return { id: server.id, name: server.name };
    },
  });

  // A server the person runs elsewhere. Dokkr records it with no cloud API behind it,
  // registers an app server and shows the install command after this.
  const addOwn = defineOperation({
    name: "server.add_own",
    description:
      "Adds a server the person already runs, at any provider, as an app server. Free. Dokkr shows a one-time install command to run on it.",
    hiddenFromTools: true,
    input: addOwnServerInput,
    plan: async ({ db, workspace }, input) => {
      await assertNameFree(db, workspace.id, input.name);
      return {
        summary: `Add your server "${input.name}"`,
        effects: [
          `Add "${input.name}" (${input.ipv4}) as an app server`,
          "Dokkr shows a one-time install command. Run it as root on a fresh Ubuntu 24.04 x86 server.",
          "The install sets the server's firewall and SSH settings and installs Docker, Caddy and the Dokkr agent.",
          "Dokkr does not bill this server. Your provider does.",
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "server", id: null, label: input.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNameFree(db, workspace.id, input.name);
      const { ownServersProjectId } =
        await import("~/features/project-pool/server/service");
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: await ownServersProjectId(db),
        kind: "server",
        data: ownServerData({ ...input, now: new Date() }),
        name: input.name,
      });
      // No token is shown yet. servers.attachCommand makes the one the person runs.
      await (
        await apps()
      ).registerAppServer(db, {
        workspaceId: workspace.id,
        serverResourceId: row.id,
        bootstrapTokenHash: hashToken(generateToken("oap")),
        now: new Date(),
        attached: true,
      });
      return { id: row.id, name: input.name };
    },
  });

  // An own server that runs in the workspace's cloud project. Dokkr labels it, applies the
  // firewalls of an app server launch and turns the own record into a normal server record.
  // Run once per server with `pnpm server:adopt`.
  const adopt = defineOperation({
    name: "server.adopt",
    description:
      "Takes over an own server that runs in the workspace's cloud project with the same public IPv4, as if Dokkr had launched it. Applies the default, web and egress firewalls. Apps and the agent keep running.",
    hiddenFromTools: true,
    input: serverIdInput,
    plan: async ({ db, workspace }, input) => {
      const resolved = await resolveAdopt({ db, workspace }, input.id, deps);
      return {
        summary: `Take over cloud server "${resolved.server.name}" as "${resolved.own.name}"`,
        effects: adoptEffects(workspace.id, resolved),
        // Cloud firewalls make the cloud drop inbound traffic the server allowed before.
        destructive: true,
        paid: true,
        cost: costOf(resolved.quote),
        quota: {
          servers: 1,
          serverType: resolved.server.serverType.name,
          primaryIpv4: resolved.server.ipv4 ? 1 : 0,
        },
        subject: subjectOf(resolved.own),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      const resolved = await resolveAdopt(ctx, input.id, deps);
      const { own, server } = resolved;
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      if (cloud.projectId !== resolved.projectId) {
        throw new Error(`Workspace ${workspace.id} moved to another project.`);
      }
      const egress = await ensureSystemFirewall(db, cloud.projectId, deps);
      const firewalls = [
        await ensureDefaultFirewall(db, workspace.id, cloud),
        await ensureWebFirewall(db, workspace.id, cloud),
      ];
      // The row moves before the labels go on, in one transaction. So the mirror sync never
      // adopts the labelled server as a second row, and a failed label call changes nothing.
      const labelled = await db.transaction(async (tx) => {
        const row = await relinkResource(tx, {
          id: own.id,
          workspaceId: workspace.id,
          kind: "server",
          projectId: cloud.projectId,
          data: server,
        });
        const appServer = await (
          await apps()
        ).markAppServerLinked(tx, {
          workspaceId: workspace.id,
          serverResourceId: own.id,
        });
        if (!row || !appServer) throw SERVER_NOT_FOUND();
        return callHetzner("Dokkr could not label the cloud server.", () =>
          cloud.provider.updateServer(server.id, {
            name: cloud.toHetznerName(own.name),
            labels: { ...server.labels, ...cloud.labels },
          }),
        );
      });
      await updateResourceData(db, {
        id: own.id,
        kind: "server",
        data: labelled,
      });

      const { openUsage } = await billing();
      const refs = serverUsageRefs(cloud.projectId, labelled);
      for (const line of resolved.quote.lines) {
        const resourceRef = refForQuoteLine(refs, line.kind);
        if (!resourceRef) continue;
        await openUsage(db, { workspaceId: workspace.id, resourceRef, line });
      }

      try {
        // One at a time: the cloud locks the server while it applies a firewall.
        for (const firewallId of [
          egress.firewallId,
          ...firewalls.map((firewall) => Number(firewall.hetznerId)),
        ]) {
          await finishActions(
            ctx,
            {
              projectId: cloud.projectId,
              provider: cloud.provider,
              clock: deps.clock,
            },
            await cloud.provider.applyFirewallToServers(firewallId, [
              server.id,
            ]),
          );
        }
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `"${own.name}" is a Dokkr server now, but its firewalls are not all applied. Apply "${DEFAULT_FIREWALL_NAME}" and "${WEB_FIREWALL_NAME}" in Firewalls.`,
          cause: error,
        });
      }

      // The server is Dokkr's and bills now. A failed read below must not fail the change.
      try {
        const fresh = (await cloud.provider.getServer(server.id)) ?? labelled;
        await updateResourceData(db, {
          id: own.id,
          kind: "server",
          data: fresh,
        });
        for (const family of ["ipv4", "ipv6"] as const) {
          const ipId = primaryIpIdOf(fresh, family);
          if (ipId === null) continue;
          const ip = await cloud.provider.getPrimaryIp(ipId);
          if (!ip) continue;
          await recordResource(db, {
            workspaceId: workspace.id,
            projectId: cloud.projectId,
            kind: "primary_ip",
            data: ip,
          });
        }
        await refreshServerLinks(db, cloud.provider, {
          workspaceId: workspace.id,
          projectId: cloud.projectId,
          servers: [fresh],
        });
      } catch (error) {
        console.error(
          `Server ${own.id} is adopted. The mirror sync records its IPs and links later.`,
          error,
        );
      }
      return {
        id: own.id,
        name: own.name,
        cloudServer: server.name,
        hetznerName: labelled.name,
        ipv4: server.ipv4,
      };
    },
  });

  return {
    create,
    power,
    rebuild,
    resize,
    rename,
    enableBackups,
    disableBackups,
    remove,
    addOwn,
    adopt,
  };
}

export const serverOperations = createServerOperations();
