import type {
  CloudResourceRow,
  WorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import type { WorkspaceRow } from "~/features/operations/server/define-operation";
import type {
  LivePoint,
  MetricSeries,
} from "~/features/servers/server/metrics";
import type { ServerDeps } from "~/features/servers/server/operations";
import type { PowerOffWorkspace } from "~/features/servers/server/unpaid-power-off";
import type { MetricWindow, ServerTypeGroup } from "~/features/servers/servers";
import type { DbOrTx } from "~/platform/db";
import type { CloudImage } from "~/providers/hetzner/resources/images";
import type { ServerType } from "~/providers/hetzner/resources/server-types";
import type { MetricType, Server } from "~/providers/hetzner/resources/servers";
import {
  defaultCloudDeps,
  getResource,
  listResources,
  refreshServerLinks,
  updateResourceData,
  withoutManaged,
} from "~/features/cloud-resources/server/service";
import { findLocation, LOCATIONS } from "~/features/locations/locations";
import { defaultServerCatalog } from "~/features/servers/server/catalog";
import {
  createTtlCache,
  metricRange,
  summarizeMetrics,
  toLivePoints,
  toMetricSeries,
} from "~/features/servers/server/metrics";
import {
  lastInStock,
  readStockHistory,
} from "~/features/servers/server/stock-history";
import { serverUsageRefs } from "~/features/servers/server/usage-refs";
import {
  isOwnServer,
  LIVE_METRICS_INTERVAL_MS,
} from "~/features/servers/servers";
import { listSshKeys } from "~/features/ssh-keys/server/service";
import {
  isOrderableIn,
  isQueueableIn,
} from "~/providers/hetzner/resources/server-types";

export type { ServerDeps } from "~/features/servers/server/operations";
export {
  serverUsageRefs,
  usageRef,
} from "~/features/servers/server/usage-refs";

// Billing reads the server env. MCP tools import this file, and unit tests import those.
const billing = () => import("~/features/billing/server/service");

// Superadmin abuse tool: powers off every running server of a workspace through system plans.
// Loaded on call, because the power-off module reads billing, and billing reads the env.
export async function powerOffWorkspaceServers(
  db: DbOrTx,
  workspace: PowerOffWorkspace,
) {
  const { powerOffWorkspaceServers: powerOff } =
    await import("~/features/servers/server/unpaid-power-off");
  return powerOff(db, workspace);
}

function cityOf(location: string) {
  return findLocation(location)?.city ?? location;
}

async function monthlyPrice(server: Server, deps: ServerDeps) {
  // The person's provider bills an own server, not Dokkr.
  if (isOwnServer(server)) return null;
  const { quoteServer, serverQuoteInput } = await billing();
  try {
    return await quoteServer(serverQuoteInput(server), deps.pricing);
  } catch (error) {
    // A type Hetzner no longer prices still runs. The page then shows no price.
    console.error(`No price for server type ${server.serverType.name}`, error);
    return null;
  }
}

// The "Per month" price of the Servers list. Null when Hetzner no longer prices the type.
export async function serverMonthlyCents(
  server: Server,
  deps: ServerDeps = defaultCloudDeps,
) {
  return (await monthlyPrice(server, deps))?.monthlyCents ?? null;
}

// Hetzner gives each server a /64. Its first address (::1) is the one the server uses.
function ipv6AddressOf(network: string | null) {
  return network ? network.replace(/\/\d+$/, "1") : null;
}

function toSummary(
  row: CloudResourceRow<"server">,
  monthlyCents: number | null,
) {
  const data = row.data;
  return {
    id: row.id,
    name: row.name,
    status: data.status,
    location: data.location,
    city: isOwnServer(data) ? "Your server" : cityOf(data.location),
    // An own server runs at the person's provider. Dokkr has no cloud API for it.
    own: isOwnServer(data),
    serverType: data.serverType,
    image: data.image
      ? { name: data.image.name, osFlavor: data.image.osFlavor }
      : null,
    ipv4: data.ipv4,
    ipv6: ipv6AddressOf(data.ipv6),
    ipv6Network: data.ipv6,
    backups: data.backupWindow !== null,
    monthlyCents,
    createdAt: row.createdAt,
  };
}

export type ServerSummary = ReturnType<typeof toSummary>;

export async function listServers(
  db: DbOrTx,
  workspaceId: string,
  deps: ServerDeps = defaultCloudDeps,
) {
  const rows = withoutManaged(await listResources(db, workspaceId, "server"));
  const quotes = await Promise.all(
    rows.map((row) => monthlyPrice(row.data, deps)),
  );
  return rows.map((row, index) =>
    toSummary(row, quotes[index]?.monthlyCents ?? null),
  );
}

export async function countServers(db: DbOrTx, workspaceId: string) {
  return (await listResources(db, workspaceId, "server")).length;
}

// Everything the server page shows. Null when the workspace does not own the server.
export async function getServerDetail(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  deps: ServerDeps = defaultCloudDeps,
) {
  const row = await getResource(db, workspaceId, "server", id);
  if (!row) return null;
  const data = row.data;
  const [ips, volumes, networks, firewalls, quote, month] = await Promise.all([
    listResources(db, workspaceId, "primary_ip"),
    listResources(db, workspaceId, "volume"),
    listResources(db, workspaceId, "network"),
    listResources(db, workspaceId, "firewall"),
    monthlyPrice(data, deps),
    billing().then(({ monthToDate }) => monthToDate(db, workspaceId)),
  ]);
  const sameProject = (other: { hetznerProjectId: string }) =>
    other.hetznerProjectId === row.hetznerProjectId;
  const refs = serverUsageRefs(row.hetznerProjectId, data);
  const ownRefs = new Set(Object.values(refs));
  const reverseDns = (address: string | null) => {
    if (!address) return null;
    for (const ip of ips) {
      if (!sameProject(ip)) continue;
      const entry = ip.data.dnsPtr.find((ptr) => ptr.ip === address);
      if (entry) return entry.dnsPtr;
    }
    return null;
  };
  const ipv6Address = ipv6AddressOf(data.ipv6);

  return {
    ...toSummary(row, quote?.monthlyCents ?? null),
    hetznerCreatedAt: data.createdAt,
    primaryDiskGb: data.primaryDiskGb,
    locked: data.locked,
    rescueEnabled: data.rescueEnabled,
    backupWindow: data.backupWindow,
    protection: data.protection,
    traffic: data.traffic,
    addresses: [
      ...(data.ipv4
        ? [
            {
              family: "IPv4" as const,
              address: data.ipv4,
              reverseDns: reverseDns(data.ipv4),
            },
          ]
        : []),
      ...(data.ipv6
        ? [
            {
              family: "IPv6" as const,
              address: ipv6Address ?? data.ipv6,
              reverseDns: reverseDns(ipv6Address),
            },
          ]
        : []),
    ],
    privateNetworks: data.privateNetworks.map((attachment) => ({
      ip: attachment.ip,
      name:
        networks.find(
          (network) =>
            sameProject(network) &&
            network.hetznerId === String(attachment.networkId),
        )?.name ?? "Private network",
    })),
    firewalls: data.firewallIds.map((firewallId) => {
      const owned = firewalls.find(
        (firewall) =>
          sameProject(firewall) && firewall.hetznerId === String(firewallId),
      );
      return owned
        ? { id: owned.id, name: owned.name, system: false }
        : { id: null, name: "Dokkr egress firewall", system: true };
    }),
    volumes: volumes
      .filter(
        (volume) => sameProject(volume) && volume.data.assignee?.id === data.id,
      )
      .map((volume) => ({
        id: volume.id,
        name: volume.name,
        sizeGb: volume.data.sizeGb,
      })),
    billing: {
      lines: (quote?.lines ?? []).map((line) => ({
        label: line.label,
        monthlyCents: line.monthlyCents,
        hourlyMillicents: line.hourlyMillicents,
      })),
      monthToDateCents: month.lines
        .filter((line) => ownRefs.has(line.resourceRef))
        .reduce((sum, line) => sum + line.cents, 0),
    },
  };
}

export type ServerDetail = NonNullable<
  Awaited<ReturnType<typeof getServerDetail>>
>;

// Reads the server from Hetzner and updates the mirror, e.g. after its actions finished.
export async function refreshServer(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  deps: ServerDeps = defaultCloudDeps,
) {
  const row = await getResource(db, workspaceId, "server", id);
  if (!row) return null;
  // An own server has no cloud API to refresh from. Its agent reports instead.
  if (isOwnServer(row.data)) return row;
  const { cloud } = await deps.providers(
    db,
    row.hetznerProjectId,
    "interactive",
  );
  const server = await cloud.getServer(Number(row.hetznerId));
  // A deleted server stays until the mirror sync marks it gone.
  if (!server) return row;
  const updated = await updateResourceData(db, {
    id: row.id,
    kind: "server",
    data: server,
  });
  // Volumes attach and firewalls apply only when the create actions finish.
  await refreshServerLinks(db, cloud, {
    workspaceId,
    projectId: row.hetznerProjectId,
    servers: [row.data, server],
  });
  return updated;
}

function groupOf(type: ServerType): ServerTypeGroup {
  if (type.cpuType === "dedicated") return "dedicated";
  if (type.architecture === "arm") return "arm";
  if (type.category === "regular_purpose") return "regular";
  return "shared";
}

const OS_LABELS: Record<string, string> = {
  ubuntu: "Ubuntu",
  debian: "Debian",
  fedora: "Fedora",
  centos: "CentOS",
  rocky: "Rocky Linux",
  alma: "AlmaLinux",
  opensuse: "openSUSE",
};

interface ImageVersion {
  name: string;
  description: string;
  architectures: string[];
}

function groupImages(images: CloudImage[]) {
  const byFlavor = new Map<string, Map<string, ImageVersion>>();
  for (const image of images) {
    if (!image.name) continue;
    const versions =
      byFlavor.get(image.osFlavor) ?? new Map<string, ImageVersion>();
    const version: ImageVersion = versions.get(image.name) ?? {
      name: image.name,
      description: image.description,
      architectures: [],
    };
    version.architectures.push(image.architecture);
    versions.set(image.name, version);
    byFlavor.set(image.osFlavor, versions);
  }
  return [...byFlavor.entries()]
    .map(([flavor, versions]) => ({
      flavor,
      label: OS_LABELS[flavor] ?? flavor,
      versions: [...versions.values()].sort((a, b) =>
        b.name.localeCompare(a.name, "en", { numeric: true }),
      ),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

// What the launch wizard offers: locations, priced server types, system images, SSH keys and quota.
export async function getCreateOptions(
  db: DbOrTx,
  workspace: WorkspaceRow,
  deps: ServerDeps = defaultCloudDeps,
) {
  const { sellingPrices, getQuotaStatus } = await billing();
  const [catalog, prices, quota, sshKeys, linkable, stockHistory] =
    await Promise.all([
      (deps.catalog ?? defaultServerCatalog).get(db, workspace),
      sellingPrices(deps.pricing),
      getQuotaStatus(db, workspace.id),
      listSshKeys(db, workspace.id),
      listLinkable(db, workspace.id),
      readStockHistory(db),
    ]);
  const pricesByType = new Map(
    prices.serverTypes.map((type) => [type.name, type.prices]),
  );
  const dedicatedLock = quota.limits.dedicatedCpu
    ? null
    : "Dedicated vCPU servers unlock after your first paid invoice.";

  const serverTypes = catalog.serverTypes
    .filter((type) => type.deprecation === null && pricesByType.has(type.name))
    .map((type) => {
      const group = groupOf(type);
      const typePrices = pricesByType.get(type.name) ?? [];
      return {
        name: type.name,
        description: type.description,
        group,
        cores: type.cores,
        memoryGb: type.memoryGb,
        diskGb: type.diskGb,
        architecture: type.architecture,
        cpuType: type.cpuType,
        locked: group === "dedicated" ? dedicatedLock : null,
        availableIn: LOCATIONS.filter((location) =>
          isOrderableIn(type, location.code),
        ).map((location): string => location.code),
        // Sold here but out of stock now. Dokkr can queue the order until stock returns.
        queueableIn: LOCATIONS.filter(
          (location) =>
            isQueueableIn(type, location.code) &&
            typePrices.some((price) => price.location === location.code),
        ).map((location): string => location.code),
        lastInStock: LOCATIONS.filter((location) =>
          isQueueableIn(type, location.code),
        ).map((location) =>
          lastInStock(stockHistory, type.name, location.code),
        ),
        prices: typePrices.map((price) => ({
          location: price.location,
          monthlyCents: price.monthlyCents,
          hourlyMillicents: price.hourlyMillicents,
          includedTrafficBytes: price.includedTrafficBytes,
        })),
      };
    })
    .sort((a, b) => a.cores - b.cores || a.memoryGb - b.memoryGb);

  return {
    locations: LOCATIONS.map((location) => ({
      ...location,
      availableTypes: serverTypes.filter((type) =>
        type.availableIn.includes(location.code),
      ).length,
    })),
    serverTypes,
    images: groupImages(catalog.images),
    sshKeys: sshKeys.map((key) => ({
      id: key.id,
      name: key.name,
      fingerprint: key.fingerprint,
      algorithm: key.algorithm,
    })),
    ...linkable,
    ipPrices: {
      ipv4: prices.primaryIpv4.map(({ location, monthlyCents }) => ({
        location,
        monthlyCents,
      })),
      ipv6: prices.primaryIpv6.map(({ location, monthlyCents }) => ({
        location,
        monthlyCents,
      })),
    },
    backupPercent: Number(prices.backupPercentage),
    quota: {
      servers: { used: quota.used.servers, limit: quota.limits.servers },
      primaryIpv4: {
        used: quota.used.primaryIpv4,
        limit: quota.limits.primaryIpv4,
      },
      dedicatedCpu: quota.limits.dedicatedCpu,
    },
  };
}

// Resources a new server can use. Each one must sit in the workspace's Hetzner project.
async function listLinkable(db: DbOrTx, workspaceId: string) {
  const [networks, firewalls, volumes, placementGroups, images] =
    await Promise.all([
      listResources(db, workspaceId, "network"),
      listResources(db, workspaceId, "firewall").then(withoutManaged),
      listResources(db, workspaceId, "volume").then(withoutManaged),
      listResources(db, workspaceId, "placement_group"),
      listResources(db, workspaceId, "image"),
    ]);
  return {
    networks: networks.map((network) => ({
      id: network.id,
      name: network.name,
      ipRange: network.data.ipRange,
      zones: [
        ...new Set(network.data.subnets.map((subnet) => subnet.networkZone)),
      ],
    })),
    firewalls: firewalls.map((firewall) => ({
      id: firewall.id,
      name: firewall.name,
      ruleCount: firewall.data.rules.length,
    })),
    volumes: volumes
      .filter((volume) => volume.data.assignee === null)
      .map((volume) => ({
        id: volume.id,
        name: volume.name,
        sizeGb: volume.data.sizeGb,
        location: volume.data.location,
      })),
    placementGroups: placementGroups.map((group) => ({
      id: group.id,
      name: group.name,
      serverCount: group.data.serverIds.length,
    })),
    snapshots: images
      .filter(
        (image) =>
          image.data.type === "snapshot" && image.data.status === "available",
      )
      .map((image) => ({
        id: image.id,
        name: image.name,
        architecture: image.data.architecture,
        diskSizeGb: image.data.diskSizeGb,
        osFlavor: image.data.osFlavor,
        createdAt: image.data.createdAt,
      })),
  };
}

export type CreateOptions = Awaited<ReturnType<typeof getCreateOptions>>;

const metricsCache = createTtlCache<MetricSeries[]>();
const liveCache = createTtlCache<LivePoint[]>();

// Short windows refresh often. Long windows change slowly, so they cache longer.
const METRICS_TTL_MS: Record<MetricWindow, number> = {
  "1h": 30_000,
  "24h": 5 * 60_000,
  "7d": 15 * 60_000,
};

async function metricsProvider(
  db: DbOrTx,
  row: CloudResourceRow<"server">,
  deps: ServerDeps,
): Promise<WorkspaceCloud["provider"]> {
  const { cloud } = await deps.providers(
    db,
    row.hetznerProjectId,
    "interactive",
  );
  return cloud;
}

async function loadSeries(
  db: DbOrTx,
  row: CloudResourceRow<"server">,
  input: { type: MetricType; window: MetricWindow },
  deps: ServerDeps,
) {
  return metricsCache.get(
    `${row.id}:${input.type}:${input.window}`,
    METRICS_TTL_MS[input.window],
    async () => {
      const provider = await metricsProvider(db, row, deps);
      const range = metricRange(input.window, Date.now());
      const metrics = await provider.getServerMetrics(Number(row.hetznerId), {
        types: [input.type],
        ...range,
      });
      return toMetricSeries(metrics, input.type, row.data.serverType.cores);
    },
  );
}

// Null when the workspace does not own the server.
export async function getServerMetrics(
  db: DbOrTx,
  workspaceId: string,
  input: { id: string; type: MetricType; window: MetricWindow },
  deps: ServerDeps = defaultCloudDeps,
) {
  const row = await getResource(db, workspaceId, "server", input.id);
  if (!row) return null;
  const stepSeconds = metricRange(input.window, 0).stepSeconds;
  if (isOwnServer(row.data)) {
    return { window: input.window, stepSeconds, series: [], unavailable: true };
  }
  // The page renders these on the server. A failed Hetzner read shows a notice, not an error page.
  try {
    const series = await loadSeries(db, row, input, deps);
    return { window: input.window, stepSeconds, series, unavailable: false };
  } catch (error) {
    console.error(`Metrics of server ${row.id} are unavailable`, error);
    return { window: input.window, stepSeconds, series: [], unavailable: true };
  }
}

// CPU and network load over a window, for agents.
export async function getServerMetricsSummary(
  db: DbOrTx,
  workspaceId: string,
  input: { id: string; window: MetricWindow },
  deps: ServerDeps = defaultCloudDeps,
) {
  const row = await getResource(db, workspaceId, "server", input.id);
  if (!row || isOwnServer(row.data)) return null;
  const [cpu, network] = await Promise.all([
    loadSeries(db, row, { type: "cpu", window: input.window }, deps),
    loadSeries(db, row, { type: "network", window: input.window }, deps),
  ]);
  return {
    id: row.id,
    name: row.name,
    window: input.window,
    ...summarizeMetrics({
      cpu,
      network,
      stepSeconds: metricRange(input.window, 0).stepSeconds,
    }),
  };
}

const LIVE_SPAN_MS = 5 * 60_000;

// The last 5 minutes of CPU and network. One Hetzner request serves every viewer of the server.
export async function loadLiveMetrics(
  db: DbOrTx,
  row: CloudResourceRow<"server">,
  deps: ServerDeps = defaultCloudDeps,
) {
  if (isOwnServer(row.data)) return Promise.resolve([]);
  return liveCache.get(row.id, LIVE_METRICS_INTERVAL_MS - 1000, async () => {
    const provider = await metricsProvider(db, row, deps);
    const now = Date.now();
    const metrics = await provider.getServerMetrics(Number(row.hetznerId), {
      types: ["cpu", "network"],
      start: new Date(now - LIVE_SPAN_MS),
      end: new Date(now),
      stepSeconds: LIVE_METRICS_INTERVAL_MS / 1000,
    });
    return toLivePoints([
      ...toMetricSeries(metrics, "cpu", row.data.serverType.cores),
      ...toMetricSeries(metrics, "network", row.data.serverType.cores),
    ]);
  });
}

export { issueAttachCommand } from "~/features/servers/server/attach";
