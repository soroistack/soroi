// What hangs off the orbit map's bodies or floats in its outer lane: domain dots, extra disks
// and file storage depots. Pure geometry, called by layoutOrbitMap. The same input gives the same picture.
import type {
  Moon,
  OrbitInput,
  Planet,
} from "~/features/home/components/orbit-map-layout";

export type DomainTone = "active" | "pending" | "error";

// Each body shows this many domains, disks or depots. The rest show as "+N".
export const VISIBLE_PER_BODY = 3;

// A body's domains as tiny dots on one small orbit around it. A moon's dots sit in the
// moon's own group, so cx and cy are 0 and the dots move with the moon.
export interface DomainDots {
  host: "moon" | "planet";
  hostId: string;
  cx: number;
  cy: number;
  orbit: number;
  // Radians at t = 0 and radians per second.
  angle0: number;
  speed: number;
  dotR: number;
  dots: { id: string; name: string; tone: DomainTone; offset: number }[];
  // Domains beyond the cap. Only the tooltip names this number.
  more: number;
}

export interface DiskArc {
  id: string;
  name: string;
  sizeGb: number;
  serverId: string;
  path: string;
  width: number;
  // The middle of the arc, where the tooltip points.
  tipX: number;
  tipY: number;
}

export interface Disc {
  id: string;
  name: string;
  sizeGb: number;
  x: number;
  y: number;
  r: number;
}

export interface Depot {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
  // 0–1 of the box in use, drawn as an arc around it.
  used: number;
  ringR: number;
  usage: string;
  labelY: number;
}

export interface Overflow {
  id: string;
  kind: "disks" | "storage";
  count: number;
  x: number;
  y: number;
  hostId: string | null;
}

// One row of the outer lane: a flat ellipse seen edge on. Items stand on its front edge.
export interface Lane {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Outposts {
  domainDots: DomainDots[];
  diskArcs: DiskArc[];
  discs: Disc[];
  depots: Depot[];
  overflows: Overflow[];
  lanes: Lane[];
}

type Domain = NonNullable<OrbitInput["domains"]>[number];
type Volume = NonNullable<OrbitInput["volumes"]>[number];
type Storage = NonNullable<OrbitInput["storage"]>[number];

type LaneItem =
  | { kind: "depot"; storage: Storage }
  | { kind: "disc"; volume: Volume }
  | { kind: "overflow"; of: Overflow["kind"]; count: number };

const PAD = 16;
const DEG = Math.PI / 180;
// Disks hug the planet from its lower left, clockwise over the top. They stop before the
// bottom, where the "+N" chip goes.
const DISK_START = 150;
const DISK_GAP = 12;
const DISK_MAX_SWEEP = 240;
const DISK_OVERFLOW_ANGLE = 105;
// Domain dots around a moon turn once in 12 s, around a planet once in 90 s.
const MOON_DOT_SPEED = (2 * Math.PI) / 12;
const PLANET_DOT_SPEED = (2 * Math.PI) / 90;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 100) / 100;
const byName = (
  a: { name: string; id: string },
  b: { name: string; id: string },
) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);

// A stable number in [0, 1) from an ID, so each body starts its dots at its own angle.
function phaseOf(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

function polar(cx: number, cy: number, radius: number, degrees: number) {
  return {
    x: round(cx + Math.cos(degrees * DEG) * radius),
    y: round(cy + Math.sin(degrees * DEG) * radius),
  };
}

function arcPath(
  cx: number,
  cy: number,
  radius: number,
  from: number,
  sweep: number,
) {
  const start = polar(cx, cy, radius, from);
  const end = polar(cx, cy, radius, from + sweep);
  const large = sweep > 180 ? 1 : 0;
  return `M${start.x} ${start.y} A${round(radius)} ${round(radius)} 0 ${large} 1 ${end.x} ${end.y}`;
}

// Bigger disks draw thicker and longer arcs. 10 GB is the smallest volume.
export function diskArcShape(sizeGb: number, scale: number) {
  const steps = Math.log2(Math.max(10, sizeGb) / 10);
  return {
    width: round(clamp(1.5 + steps, 1.5, 4.5) * Math.max(scale, 0.8)),
    sweep: clamp(30 + 20 * steps, 30, 100),
  };
}

export function discRadius(sizeGb: number, scale: number) {
  const steps = Math.log2(Math.max(10, sizeGb) / 10);
  return round(clamp(3 + steps * 1.2, 3, 7) * Math.max(scale, 0.8));
}

export function depotUsage(usedBytes: number, sizeBytes: number) {
  return sizeBytes > 0 ? round(clamp(usedBytes / sizeBytes, 0, 1)) : 0;
}

// The radius of a planet's domain dots: clear of its disks and inside its first moon ring.
export function planetDotOrbit(planetR: number, scale: number) {
  return round(planetR + 12 * scale);
}

export function moonDotOrbit(moonR: number, scale: number) {
  return round(moonR + 4.5 * Math.max(scale, 0.8));
}

// Where the dots of a group have turned to at this time, in degrees for an SVG rotate().
export function domainDotsRotation(group: DomainDots, seconds: number) {
  return ((group.angle0 + group.speed * seconds) / DEG) % 360;
}

function split<T>(items: readonly T[]) {
  return {
    shown: items.slice(0, VISIBLE_PER_BODY),
    more: Math.max(0, items.length - VISIBLE_PER_BODY),
  };
}

// Sorts the outposts to their bodies. Domains that point at no body on the map are not drawn.
// Disks without a planet go to the lane.
function sortOut(
  input: OrbitInput,
  planets: readonly Planet[],
  moons: readonly Moon[],
) {
  const planetIds = new Set(planets.map((planet) => planet.id));
  const moonIds = new Set(moons.map((moon) => moon.id));
  const onPlanet = new Map<string, Domain[]>();
  const onMoon = new Map<string, Domain[]>();
  for (const domain of [...(input.domains ?? [])].sort(byName)) {
    if (domain.appId !== null) {
      if (moonIds.has(domain.appId)) {
        onMoon.set(domain.appId, [...(onMoon.get(domain.appId) ?? []), domain]);
      }
      continue;
    }
    const host = domain.serverIds.find((id) => planetIds.has(id));
    if (host) onPlanet.set(host, [...(onPlanet.get(host) ?? []), domain]);
  }
  const disks = new Map<string, Volume[]>();
  const floatingVolumes: Volume[] = [];
  for (const volume of [...(input.volumes ?? [])].sort(byName)) {
    if (volume.serverId !== null && planetIds.has(volume.serverId)) {
      disks.set(volume.serverId, [
        ...(disks.get(volume.serverId) ?? []),
        volume,
      ]);
    } else {
      floatingVolumes.push(volume);
    }
  }
  const storage = [...(input.storage ?? [])].sort(byName);
  return { onPlanet, onMoon, disks, floatingVolumes, storage };
}

function laneItems(sorted: ReturnType<typeof sortOut>): LaneItem[] {
  const group = <T>(
    items: readonly T[],
    toItem: (item: T) => LaneItem,
    of: Overflow["kind"],
  ): LaneItem[] => {
    const { shown, more } = split(items);
    return [
      ...shown.map(toItem),
      ...(more > 0 ? [{ kind: "overflow" as const, of, count: more }] : []),
    ];
  };
  return [
    ...group(
      sorted.storage,
      (storage) => ({ kind: "depot", storage }),
      "storage",
    ),
    ...group(
      sorted.floatingVolumes,
      (volume) => ({ kind: "disc", volume }),
      "disks",
    ),
  ];
}

const ITEM_WIDTH: Record<LaneItem["kind"], number> = {
  depot: 76,
  disc: 30,
  overflow: 30,
};

// Fills lane rows left to right. A new group starts after a small gap.
function flowRows(items: readonly LaneItem[], width: number, scale: number) {
  const usable = width - PAD * 2;
  const rows: { item: LaneItem; left: number; width: number }[][] = [];
  let row: { item: LaneItem; left: number; width: number }[] = [];
  let cursor = 0;
  let group: string | null = null;
  for (const item of items) {
    const itemWidth = ITEM_WIDTH[item.kind] * scale;
    const ownGroup =
      item.kind === "depot" ||
      (item.kind === "overflow" && item.of === "storage")
        ? "storage"
        : "disks";
    const gap = row.length > 0 && ownGroup !== group ? 14 * scale : 0;
    if (row.length > 0 && cursor + gap + itemWidth > usable) {
      rows.push(row);
      row = [];
      cursor = 0;
    }
    const left = row.length > 0 ? cursor + gap : 0;
    row.push({ item, left, width: itemWidth });
    cursor = left + itemWidth;
    group = ownGroup;
  }
  if (row.length > 0) rows.push(row);
  return rows;
}

const rowHeight = (row: readonly { item: LaneItem }[], scale: number) =>
  round((row.some((entry) => entry.item.kind === "depot") ? 66 : 38) * scale);

// The height of the outer lane, so layoutOrbitMap can size the map before placing it.
export function laneHeight(
  input: OrbitInput,
  frame: {
    planets: readonly Planet[];
    moons: readonly Moon[];
    width: number;
    scale: number;
  },
) {
  const rows = flowRows(
    laneItems(sortOut(input, frame.planets, frame.moons)),
    frame.width,
    frame.scale,
  );
  if (rows.length === 0) return 0;
  return round(
    rows.reduce((sum, row) => sum + rowHeight(row, frame.scale), 0) +
      8 * frame.scale,
  );
}

function dotsOf(domains: readonly Domain[]) {
  const { shown, more } = split(domains);
  return {
    more,
    dots: shown.map((domain, index) => ({
      id: domain.id,
      name: domain.name,
      tone: domain.tone,
      offset: round((2 * Math.PI * index) / shown.length),
    })),
  };
}

export function placeOutposts(
  input: OrbitInput,
  frame: {
    planets: readonly Planet[];
    moons: readonly Moon[];
    width: number;
    scale: number;
    laneTop: number;
  },
): Outposts {
  const { planets, moons, width, scale } = frame;
  const sorted = sortOut(input, planets, moons);
  const dotR = round(1.6 * clamp(scale, 0.8, 1.2));
  const outposts: Outposts = {
    domainDots: [],
    diskArcs: [],
    discs: [],
    depots: [],
    overflows: [],
    lanes: [],
  };

  for (const planet of planets) {
    const domains = sorted.onPlanet.get(planet.id) ?? [];
    if (domains.length > 0) {
      outposts.domainDots.push({
        host: "planet",
        hostId: planet.id,
        cx: planet.x,
        cy: planet.y,
        orbit: planetDotOrbit(planet.r, scale),
        angle0: round(phaseOf(`dots:${planet.id}`) * 2 * Math.PI),
        speed: round(PLANET_DOT_SPEED * 10_000) / 10_000,
        dotR,
        ...dotsOf(domains),
      });
    }

    const disks = split(sorted.disks.get(planet.id) ?? []);
    const shapes = disks.shown.map((volume) =>
      diskArcShape(volume.sizeGb, scale),
    );
    const total = shapes.reduce((sum, shape) => sum + shape.sweep, 0);
    // Many large disks shrink together, so the arcs never close the ring.
    const fit = total > DISK_MAX_SWEEP ? DISK_MAX_SWEEP / total : 1;
    const ringR = planet.r + 5 * scale;
    let angle = DISK_START;
    disks.shown.forEach((volume, index) => {
      const shape = shapes[index] ?? diskArcShape(volume.sizeGb, scale);
      const sweep = round(shape.sweep * fit);
      const tip = polar(planet.x, planet.y, ringR, angle + sweep / 2);
      outposts.diskArcs.push({
        id: volume.id,
        name: volume.name,
        sizeGb: volume.sizeGb,
        serverId: planet.id,
        path: arcPath(planet.x, planet.y, ringR, angle, sweep),
        width: shape.width,
        tipX: tip.x,
        tipY: tip.y,
      });
      angle += sweep + DISK_GAP;
    });
    if (disks.more > 0) {
      outposts.overflows.push({
        id: `disks-${planet.id}`,
        kind: "disks",
        count: disks.more,
        ...polar(
          planet.x,
          planet.y,
          planet.r + 14 * scale,
          DISK_OVERFLOW_ANGLE,
        ),
        hostId: planet.id,
      });
    }
  }

  for (const moon of moons) {
    const domains = sorted.onMoon.get(moon.id) ?? [];
    if (domains.length === 0) continue;
    outposts.domainDots.push({
      host: "moon",
      hostId: moon.id,
      cx: 0,
      cy: 0,
      orbit: moonDotOrbit(moon.r, scale),
      angle0: round(phaseOf(`dots:${moon.id}`) * 2 * Math.PI),
      speed: round(MOON_DOT_SPEED * 10_000) / 10_000,
      dotR,
      ...dotsOf(domains),
    });
  }

  const rows = flowRows(laneItems(sorted), width, scale);
  let top = frame.laneTop;
  for (const row of rows) {
    const hasDepot = row.some((entry) => entry.item.kind === "depot");
    const lane = {
      cx: round(width / 2),
      cy: round(top + (hasDepot ? 24 : 14) * scale),
      rx: round(width / 2 - PAD),
      ry: round(6 * scale),
    };
    outposts.lanes.push(lane);
    const used = (row.at(-1)?.left ?? 0) + (row.at(-1)?.width ?? 0);
    // Each row sits in the middle of the map.
    const offset = PAD + (width - PAD * 2 - used) / 2;
    for (const { item, left, width: itemWidth } of row) {
      const x = round(offset + left + itemWidth / 2);
      // The front edge of the lane ellipse at this x.
      const along = clamp((x - lane.cx) / lane.rx, -1, 1);
      const y = round(lane.cy + lane.ry * Math.sqrt(1 - along * along));
      if (item.kind === "depot") {
        const r = round(11 * Math.max(scale, 0.8));
        const ringR = round(r + 4 * scale);
        const share = depotUsage(
          item.storage.usedBytes,
          item.storage.sizeBytes,
        );
        outposts.depots.push({
          id: item.storage.id,
          name: item.storage.name,
          x,
          y,
          r,
          used: share,
          ringR,
          // A full circle cannot be one arc, so a full box stops just short.
          usage:
            share > 0
              ? arcPath(x, y, ringR, -90, Math.min(share, 0.999) * 360)
              : "",
          labelY: round(y + ringR + 13 * Math.max(scale, 0.8)),
        });
      } else if (item.kind === "disc") {
        outposts.discs.push({
          id: item.volume.id,
          name: item.volume.name,
          sizeGb: item.volume.sizeGb,
          x,
          y,
          r: discRadius(item.volume.sizeGb, scale),
        });
      } else {
        outposts.overflows.push({
          id: `lane-${item.of}`,
          kind: item.of,
          count: item.count,
          x,
          y,
          hostId: null,
        });
      }
    }
    top += rowHeight(row, scale);
  }
  return outposts;
}
