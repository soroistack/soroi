import type { StackOverview } from "~/features/apps/server/stack-overview";
import type { OrbitLayout } from "~/features/home/components/orbit-map-layout";
import type { OrbitTooltipContent } from "~/features/home/components/OrbitTooltip";
import { DOMAIN_STATUS_VIEW } from "~/features/apps/components/app-status";
import { setupDotStatus, SETUP_STATUS_LABELS } from "~/features/home/home";
import { formatBytes } from "~/features/storage-boxes/storage-boxes";
import { RESOURCE_STATUSES } from "~/ui/resource-status";

export interface OutpostTarget {
  // appDomains and serverDomains carry the app or server ID.
  kind: "appDomains" | "serverDomains" | "volume" | "depot" | "overflow";
  id: string;
}

export interface PlacedTooltip {
  content: OrbitTooltipContent;
  x: number;
  y: number;
}

const OVERFLOW_NOUNS = {
  disks: ["extra disk", "extra disks"],
  storage: ["file storage", "file storage"],
} as const;

function statusOf(group: "domains" | "storage", status: string) {
  const dot = setupDotStatus(group, status);
  return {
    status: dot,
    statusLabel: SETUP_STATUS_LABELS[status] ?? RESOURCE_STATUSES[dot].label,
  };
}

function withMore(lines: string[], more: number) {
  return more > 0 ? [...lines, `+${more} more`] : lines;
}

function waitingLabel(waiting: number) {
  return waiting > 0
    ? { status: "starting" as const, statusLabel: `${waiting} waiting for DNS` }
    : { status: "running" as const, statusLabel: "Active" };
}

// What a domain, disk, depot or "+N" chip on the orbit map is, and where its tooltip points.
export function outpostTooltip(
  target: OutpostTarget,
  layout: OrbitLayout,
  stack: StackOverview,
): PlacedTooltip | null {
  const planetName = (id: string | null) =>
    layout.planets.find((planet) => planet.id === id)?.name ?? null;

  if (target.kind === "appDomains" || target.kind === "serverDomains") {
    const host = target.kind === "appDomains" ? "moon" : "planet";
    const group = layout.domainDots.find(
      (entry) => entry.host === host && entry.hostId === target.id,
    );
    if (!group) return null;
    if (target.kind === "appDomains") {
      const app = stack.apps.find((entry) => entry.id === target.id);
      const moon = layout.moons.find((entry) => entry.id === target.id);
      if (!app || !moon) return null;
      const domains = app.domains
        .filter((domain) =>
          group.dots.some((dot) => dot.name === domain.domain),
        )
        .sort((a, b) => a.domain.localeCompare(b.domain, "en"));
      // The animation frame moves this with the moon. It starts at the moon's t = 0 place.
      return {
        x: moon.cx + Math.cos(moon.angle0) * moon.orbit,
        y: moon.cy + Math.sin(moon.angle0) * moon.orbit - group.orbit,
        content: {
          kind: "App domains",
          name: app.name,
          ...waitingLabel(
            app.domains.filter((domain) => domain.status !== "active").length,
          ),
          detail: "Open the app's domains",
          lines: withMore(
            domains.map(
              (domain) =>
                `${domain.domain} · ${DOMAIN_STATUS_VIEW[domain.status].label}`,
            ),
            group.more,
          ),
        },
      };
    }
    const planet = layout.planets.find((entry) => entry.id === target.id);
    if (!planet) return null;
    const zones = group.dots.flatMap((dot) => {
      const zone = stack.zones.find((entry) => entry.id === dot.id);
      return zone ? [zone] : [];
    });
    const total = group.dots.length + group.more;
    const only = total === 1 ? zones[0] : undefined;
    return {
      x: planet.x,
      y: planet.y - group.orbit,
      content: {
        kind: `${total === 1 ? "Domain" : "Domains"} pointed at ${planet.name}`,
        name: only ? only.name : `${total} domains`,
        ...(only
          ? statusOf("domains", only.status)
          : waitingLabel(
              zones.filter((zone) => zone.status !== "active").length,
            )),
        detail: only ? "Open the domain" : "Open Domains",
        lines: only
          ? undefined
          : withMore(
              zones.map(
                (zone) =>
                  `${zone.name} · ${statusOf("domains", zone.status).statusLabel}`,
              ),
              group.more,
            ),
      },
    };
  }

  if (target.kind === "volume") {
    const volume = stack.volumes.find((entry) => entry.id === target.id);
    if (!volume) return null;
    const arc = layout.diskArcs.find((entry) => entry.id === target.id);
    const disc = layout.discs.find((entry) => entry.id === target.id);
    const at = arc
      ? { x: arc.tipX, y: arc.tipY }
      : disc
        ? { x: disc.x, y: disc.y - disc.r }
        : null;
    if (!at) return null;
    const host = planetName(arc?.serverId ?? null);
    return {
      ...at,
      content: {
        kind: "Extra disk",
        name: volume.name,
        status: volume.status === "available" ? "running" : "starting",
        statusLabel: volume.status === "available" ? "Available" : "Creating",
        detail: `${volume.sizeGb} GB · ${host ? `on ${host}` : "not attached"}`,
      },
    };
  }

  if (target.kind === "depot") {
    const depot = layout.depots.find((entry) => entry.id === target.id);
    const box = stack.storageBoxes.find((entry) => entry.id === target.id);
    if (!depot || !box) return null;
    return {
      x: depot.x,
      y: depot.y - depot.ringR,
      content: {
        kind: "File storage",
        name: box.name,
        ...statusOf("storage", box.status),
        detail: `${formatBytes(box.usedBytes)} of ${formatBytes(box.sizeBytes)} used`,
      },
    };
  }

  const overflow = layout.overflows.find((entry) => entry.id === target.id);
  if (!overflow) return null;
  const [one, many] = OVERFLOW_NOUNS[overflow.kind];
  const host = planetName(overflow.hostId);
  return {
    x: overflow.x,
    y: overflow.y - 7,
    content: {
      kind: host ? `More on ${host}` : "More",
      name: `${overflow.count} more ${overflow.count === 1 ? one : many}`,
      detail: "Open Storage",
    },
  };
}
