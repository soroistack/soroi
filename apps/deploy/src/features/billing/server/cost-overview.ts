import type { UsageKind } from "~/features/billing/billing";
import type { Quote, QuoteCatalog } from "~/features/billing/server/quote";
import type { CloudResourceKind } from "~/features/cloud-resources/cloud-resources";
import type { CloudResourceRow } from "~/features/cloud-resources/server/service";
import {
  buildFloatingIpQuote,
  buildLoadBalancerQuote,
  buildPrimaryIpQuote,
  buildServerQuote,
  buildSnapshotQuote,
  buildVolumeQuote,
  serverQuoteInput,
} from "~/features/billing/server/quote";
import { LOCATIONS } from "~/features/locations/locations";

type Row<K extends CloudResourceKind> = Pick<
  CloudResourceRow<K>,
  "id" | "name" | "hetznerProjectId" | "data"
>;

export interface CostResources {
  servers: Row<"server">[];
  volumes: Row<"volume">[];
  primaryIps: Row<"primary_ip">[];
  floatingIps: Row<"floating_ip">[];
  loadBalancers: Row<"load_balancer">[];
  images: Row<"image">[];
}

export interface CostPart {
  kind: UsageKind;
  label: string;
  monthlyCents: number;
}

const PART_LABELS: Partial<Record<UsageKind, string>> = {
  server: "Server",
  server_backup: "Daily backups",
  primary_ipv4: "Primary IPv4",
  primary_ipv6: "Primary IPv6",
};

function cityOf(location: string) {
  return LOCATIONS.find((entry) => entry.code === location)?.city ?? location;
}

// A type or location Hetzner no longer prices still runs and still costs. It gets no amount.
function quoteOrNull(build: () => Quote) {
  try {
    return build();
  } catch {
    return null;
  }
}

function sameServer(
  servers: Row<"server">[],
  projectId: string,
  matches: (server: Row<"server">["data"]) => boolean,
) {
  return servers.find(
    (server) => server.hetznerProjectId === projectId && matches(server.data),
  );
}

// What the workspace's priced resources cost per month at today's list prices.
// Servers carry their primary IPs, backups and attached volumes. Everything else is its own row.
export function buildCostOverview(
  catalog: QuoteCatalog,
  resources: CostResources,
) {
  const attachedVolumes = new Set<string>();

  const servers = resources.servers.map((server) => {
    const quote = quoteOrNull(() =>
      buildServerQuote(catalog, serverQuoteInput(server.data)),
    );
    const parts: CostPart[] = (quote?.lines ?? []).map((line) => ({
      kind: line.kind,
      label: PART_LABELS[line.kind] ?? line.label,
      monthlyCents: line.monthlyCents,
    }));
    let unpricedParts = quote ? 0 : 1;
    for (const volume of resources.volumes) {
      if (
        volume.hetznerProjectId !== server.hetznerProjectId ||
        volume.data.assignee?.id !== server.data.id
      ) {
        continue;
      }
      attachedVolumes.add(volume.id);
      const line = quoteOrNull(() => buildVolumeQuote(catalog, volume.data))
        ?.lines[0];
      if (line) {
        parts.push({
          kind: "volume",
          label: `Extra disk ${volume.name} · ${volume.data.sizeGb} GB`,
          monthlyCents: line.monthlyCents,
        });
      } else {
        unpricedParts += 1;
      }
    }
    return {
      id: server.id,
      name: server.name,
      serverType: server.data.serverType.name,
      location: server.data.location,
      city: cityOf(server.data.location),
      parts,
      monthlyCents: parts.reduce((sum, part) => sum + part.monthlyCents, 0),
      unpricedParts,
    };
  });

  const other = (
    row: { id: string; name: string },
    kind:
      | "volume"
      | "primary_ip"
      | "floating_ip"
      | "load_balancer"
      | "snapshot",
    detail: string,
    quote: Quote | null,
  ) => ({
    id: row.id,
    kind,
    name: row.name,
    detail,
    monthlyCents: quote?.monthlyCents ?? null,
  });

  const others = [
    ...resources.volumes
      .filter((volume) => !attachedVolumes.has(volume.id))
      .map((volume) =>
        other(
          volume,
          "volume",
          `${volume.data.sizeGb} GB · not attached · ${cityOf(volume.data.location)}`,
          quoteOrNull(() => buildVolumeQuote(catalog, volume.data)),
        ),
      ),
    ...resources.primaryIps
      .filter(
        (ip) =>
          !sameServer(
            resources.servers,
            ip.hetznerProjectId,
            (server) =>
              server.primaryIpv4Id === ip.data.id ||
              server.primaryIpv6Id === ip.data.id,
          ),
      )
      .map((ip) =>
        other(
          ip,
          "primary_ip",
          `${ip.data.type === "ipv4" ? "IPv4" : "IPv6"} ${ip.data.ip} · not on a server · ${cityOf(ip.data.location)}`,
          quoteOrNull(() =>
            buildPrimaryIpQuote(catalog, {
              type: ip.data.type,
              location: ip.data.location,
            }),
          ),
        ),
      ),
    ...resources.floatingIps.map((ip) => {
      const server =
        ip.data.serverId === null
          ? undefined
          : sameServer(
              resources.servers,
              ip.hetznerProjectId,
              (data) => data.id === ip.data.serverId,
            );
      return other(
        ip,
        "floating_ip",
        `Floating ${ip.data.type === "ipv4" ? "IPv4" : "IPv6"} ${ip.data.ip} · ${server ? `on ${server.name}` : "not assigned"}`,
        quoteOrNull(() =>
          buildFloatingIpQuote(catalog, {
            type: ip.data.type,
            location: ip.data.homeLocation,
          }),
        ),
      );
    }),
    ...resources.loadBalancers.map((balancer) =>
      other(
        balancer,
        "load_balancer",
        `${balancer.data.type.toUpperCase()} load balancer · ${cityOf(balancer.data.location)}`,
        quoteOrNull(() =>
          buildLoadBalancerQuote(catalog, {
            type: balancer.data.type,
            location: balancer.data.location,
          }),
        ),
      ),
    ),
    // Hetzner bills a snapshot once it reports its size. Backups are in the server's backup price.
    ...resources.images.flatMap((image) => {
      const sizeGb = image.data.imageSizeGb;
      if (image.data.type !== "snapshot" || sizeGb === null) return [];
      return [
        other(
          image,
          "snapshot",
          `Snapshot · ${Math.max(1, Math.ceil(sizeGb))} GB`,
          quoteOrNull(() => buildSnapshotQuote(catalog, { sizeGb })),
        ),
      ];
    }),
  ];

  const totalCents =
    servers.reduce((sum, server) => sum + server.monthlyCents, 0) +
    others.reduce((sum, row) => sum + (row.monthlyCents ?? 0), 0);
  const unpricedCount =
    servers.reduce((sum, server) => sum + server.unpricedParts, 0) +
    others.filter((row) => row.monthlyCents === null).length;

  return { servers, others, totalCents, unpricedCount };
}

export type CostOverview = ReturnType<typeof buildCostOverview>;
