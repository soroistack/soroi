// Pure geometry for the Home orbit map: servers are planets, apps are moons on rings around
// them, managed databases are satellites linked to the servers on their private network.
// Domains, extra disks and file storage come from orbit-map-outposts.
// The same input always gives the same picture. Time only turns the moons.
import type {
  DomainTone,
  Outposts,
} from "~/features/home/components/orbit-map-outposts";
import {
  laneHeight,
  placeOutposts,
} from "~/features/home/components/orbit-map-outposts";

export type PlanetTone = "ion" | "flare" | "danger" | "off";
export type MoonState = "live" | "deploying" | "failed" | "idle";

export interface OrbitInput {
  servers: readonly {
    id: string;
    name: string;
    status: string;
    memoryGb: number;
    cpuPercent: number | null;
    networks: readonly string[];
  }[];
  apps: readonly {
    id: string;
    name: string;
    serverId: string | null;
    cpuPercent: number | null;
    memoryBytes: number | null;
    memoryLimitBytes: number | null;
    state: MoonState;
  }[];
  databases: readonly {
    id: string;
    name: string;
    status: string;
    networks: readonly string[];
  }[];
  // Zones and app domains. A zone names the servers its A and AAAA records point at.
  domains?: readonly {
    id: string;
    name: string;
    kind: "zone" | "app";
    tone: DomainTone;
    appId: string | null;
    serverIds: readonly string[];
  }[];
  volumes?: readonly {
    id: string;
    name: string;
    sizeGb: number;
    serverId: string | null;
  }[];
  storage?: readonly {
    id: string;
    name: string;
    usedBytes: number;
    sizeBytes: number;
  }[];
}

export interface Planet {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
  // 0–1, from live CPU. Brighter means busier.
  glow: number;
  tone: PlanetTone;
  rings: number[];
  labelY: number;
}

export interface Moon {
  id: string;
  name: string;
  serverId: string;
  cx: number;
  cy: number;
  orbit: number;
  // Radians at t = 0 and radians per second.
  angle0: number;
  speed: number;
  r: number;
  brightness: number;
  state: MoonState;
}

export interface Satellite {
  id: string;
  name: string;
  x: number;
  y: number;
  size: number;
  links: { serverId: string; path: string }[];
}

export interface OrbitLayout extends Outposts {
  width: number;
  height: number;
  scale: number;
  planets: Planet[];
  moons: Moon[];
  satellites: Satellite[];
}

const DESIGN_CELL = 250;
const MIN_CELL = 190;
const LABEL_SPACE = 30;
const PAD = 16;
const MAX_RINGS = 3;
// The inner ring turns once a minute. Outer rings are slower, as real orbits are.
const BASE_SPEED = (2 * Math.PI) / 60;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 100) / 100;

// A stable number in [0, 1) from an ID, so each server starts its moons at its own angle.
export function phaseOf(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function planetRadius(memoryGb: number, scale: number) {
  const steps = Math.log2(Math.max(1, memoryGb) / 2);
  return round(clamp(14 + steps * 6, 12, 34) * scale);
}

export function planetGlow(cpuPercent: number | null) {
  if (cpuPercent === null) return 0.25;
  return round(0.2 + 0.8 * clamp(cpuPercent / 100, 0, 1));
}

export function planetTone(status: string, cpuPercent: number | null) {
  if (status === "off" || status === "stopping") return "off";
  if (status === "error" || status === "failed") return "danger";
  return cpuPercent !== null && cpuPercent >= 80 ? "flare" : "ion";
}

// Bigger moons use more of their memory limit. Unknown use draws a small moon.
export function moonRadius(
  memoryBytes: number | null,
  memoryLimitBytes: number | null,
  scale: number,
) {
  const used =
    memoryBytes !== null && memoryLimitBytes && memoryLimitBytes > 0
      ? clamp(memoryBytes / memoryLimitBytes, 0, 1)
      : 0.15;
  return round((2.5 + 3.5 * Math.sqrt(used)) * Math.max(scale, 0.8));
}

export function moonBrightness(cpuPercent: number | null) {
  if (cpuPercent === null) return 0.5;
  return round(0.4 + 0.6 * clamp(cpuPercent / 100, 0, 1));
}

// Splits moons over rings. Each ring holds as many as fit around it; the last takes the rest.
export function ringSizes(
  count: number,
  capacities: readonly number[],
): number[] {
  const sizes: number[] = [];
  let left = count;
  for (let index = 0; index < capacities.length && left > 0; index += 1) {
    const last = index === capacities.length - 1;
    const take = last ? left : Math.min(left, capacities[index] ?? 0);
    sizes.push(take);
    left -= take;
  }
  return sizes;
}

export function moonPosition(moon: Moon, seconds: number) {
  const angle = moon.angle0 + moon.speed * seconds;
  return {
    x: moon.cx + Math.cos(angle) * moon.orbit,
    y: moon.cy + Math.sin(angle) * moon.orbit,
  };
}

// A deploy flies out from the planet and curves into its moon's orbit, then starts again.
export const LAUNCH_SECONDS = 2.4;

export function launchPosition(moon: Moon, planetR: number, seconds: number) {
  const progress = (seconds % LAUNCH_SECONDS) / LAUNCH_SECONDS;
  const eased = 1 - (1 - progress) ** 3;
  const target = moon.angle0 + moon.speed * seconds;
  const angle = target - (1 - eased) * 1.2;
  const radius = planetR + (moon.orbit - planetR) * eased;
  return {
    x: moon.cx + Math.cos(angle) * radius,
    y: moon.cy + Math.sin(angle) * radius,
    progress,
  };
}

export function layoutOrbitMap(
  input: OrbitInput,
  options: { width: number; maxColumns?: number },
): OrbitLayout {
  const width = Math.max(240, options.width);
  const servers = [...input.servers].sort(
    (a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id),
  );
  if (servers.length === 0) {
    return {
      width,
      height: 0,
      scale: 1,
      planets: [],
      moons: [],
      satellites: [],
      domainDots: [],
      diskArcs: [],
      discs: [],
      depots: [],
      overflows: [],
      lanes: [],
    };
  }
  const columns = clamp(
    Math.min(
      servers.length,
      options.maxColumns ?? 4,
      Math.floor((width - PAD * 2) / MIN_CELL),
    ),
    1,
    servers.length,
  );
  const cellWidth = (width - PAD * 2) / columns;
  const scale = round(clamp(cellWidth / DESIGN_CELL, 0.6, 1.45));
  const appsByServer = new Map<string, OrbitInput["apps"][number][]>();
  for (const app of input.apps) {
    if (!app.serverId) continue;
    const list = appsByServer.get(app.serverId) ?? [];
    list.push(app);
    appsByServer.set(app.serverId, list);
  }

  // Ring radii first: they decide how tall each row is.
  const shapes = servers.map((server) => {
    const r = planetRadius(server.memoryGb, scale);
    const apps = [...(appsByServer.get(server.id) ?? [])].sort(
      (a, b) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id),
    );
    const firstRing = r + 20 * scale;
    const gap = 17 * scale;
    // Leave room for the moon's own size on the outer ring of a narrow cell.
    const maxRing = Math.max(firstRing, cellWidth / 2 - 14 * scale);
    const radii = Array.from({ length: MAX_RINGS }, (_, index) =>
      Math.min(firstRing + index * gap, maxRing),
    ).filter(
      (radius, index, all) => index === 0 || radius > (all[index - 1] ?? 0),
    );
    const capacities = radii.map((radius) =>
      Math.max(3, Math.floor((2 * Math.PI * radius) / (24 * scale))),
    );
    const sizes = ringSizes(apps.length, capacities);
    const rings = radii.slice(0, Math.max(1, sizes.length)).map(round);
    return { server, r, apps, rings, sizes };
  });

  const rows = Math.ceil(servers.length / columns);
  const rowHeights = Array.from({ length: rows }, (_, row) => {
    const inRow = shapes.slice(row * columns, row * columns + columns);
    const outer = Math.max(...inRow.map((shape) => shape.rings.at(-1) ?? 0));
    return round(outer * 2 + 16 * scale + LABEL_SPACE);
  });
  const satelliteBand = input.databases.length > 0 ? round(74 * scale) : 0;

  const planets: Planet[] = [];
  const moons: Moon[] = [];
  let top = PAD;
  shapes.forEach((shape, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    const inRow = Math.min(columns, servers.length - row * columns);
    if (column === 0 && row > 0) top += rowHeights[row - 1] ?? 0;
    // A short last row sits in the middle.
    const offset = ((columns - inRow) * cellWidth) / 2;
    const x = round(PAD + offset + cellWidth * (column + 0.5));
    const rowHeight = rowHeights[row] ?? 0;
    // Every other planet sits a little lower, so a row reads as a system, not a grid.
    const drift = columns > 1 && column % 2 === 1 ? 8 * scale : -4 * scale;
    const y = round(top + (rowHeight - LABEL_SPACE) / 2 + drift);
    const { server, r, rings, sizes, apps } = shape;
    const outer = rings.at(-1) ?? r;
    planets.push({
      id: server.id,
      name: server.name,
      x,
      y,
      r,
      glow: planetGlow(server.cpuPercent),
      tone: planetTone(server.status, server.cpuPercent),
      rings,
      labelY: round(y + outer + 18 * scale),
    });
    const phase = phaseOf(server.id) * 2 * Math.PI;
    let next = 0;
    sizes.forEach((count, ring) => {
      const orbit = rings[ring] ?? outer;
      const speed = BASE_SPEED * ((rings[0] ?? orbit) / orbit) ** 1.5;
      for (let slot = 0; slot < count; slot += 1) {
        const app = apps[next];
        next += 1;
        if (!app) continue;
        moons.push({
          id: app.id,
          name: app.name,
          serverId: server.id,
          cx: x,
          cy: y,
          orbit,
          angle0: round(phase + (2 * Math.PI * slot) / count + ring * 0.6),
          speed: round(speed * 10_000) / 10_000,
          r: moonRadius(app.memoryBytes, app.memoryLimitBytes, scale),
          brightness: moonBrightness(app.cpuPercent),
          state: app.state,
        });
      }
    });
  });

  const systems = rowHeights.reduce((sum, value) => sum + value, 0);
  const lane = laneHeight(input, { planets, moons, width, scale });
  const height = round(PAD * 2 + systems + satelliteBand + lane);
  const satellites = placeSatellites(input.databases, planets, servers, {
    width,
    y: round(PAD + systems + satelliteBand / 2),
    scale,
  });
  const outposts = placeOutposts(input, {
    planets,
    moons,
    width,
    scale,
    laneTop: round(PAD + systems + satelliteBand),
  });
  return { width, height, scale, planets, moons, satellites, ...outposts };
}

function placeSatellites(
  databases: OrbitInput["databases"],
  planets: readonly Planet[],
  servers: OrbitInput["servers"],
  frame: { width: number; y: number; scale: number },
): Satellite[] {
  const planetOf = new Map(planets.map((planet) => [planet.id, planet]));
  const linked = databases.map((database) => {
    const serverIds = servers
      .filter((server) =>
        server.networks.some((net) => database.networks.includes(net)),
      )
      .map((server) => server.id);
    const xs = serverIds.flatMap((id) => {
      const planet = planetOf.get(id);
      return planet ? [planet.x] : [];
    });
    const wanted =
      xs.length > 0
        ? xs.reduce((sum, value) => sum + value, 0) / xs.length
        : Number.POSITIVE_INFINITY;
    return { database, serverIds, wanted };
  });
  linked.sort(
    (a, b) =>
      a.wanted - b.wanted || a.database.name.localeCompare(b.database.name),
  );
  const spacing = 64 * frame.scale;
  const margin = PAD + 24 * frame.scale;
  const xs: number[] = [];
  let free = margin;
  // Unlinked databases go after the linked ones, left to right.
  for (const entry of linked) {
    const wanted = Number.isFinite(entry.wanted) ? entry.wanted : free;
    const x = Math.max(wanted, free);
    xs.push(x);
    free = x + spacing;
  }
  // If the row ran off the right edge, slide it back as one piece.
  const overflow = (xs.at(-1) ?? 0) - (frame.width - margin);
  const shift = overflow > 0 ? overflow : 0;
  return linked.map((entry, index) => {
    const x = round(Math.max(margin, (xs[index] ?? margin) - shift));
    const y = frame.y;
    return {
      id: entry.database.id,
      name: entry.database.name,
      x,
      y,
      size: round(7 * Math.max(frame.scale, 0.8)),
      links: entry.serverIds.flatMap((serverId) => {
        const planet = planetOf.get(serverId);
        if (!planet) return [];
        const startY = round(planet.y + planet.r);
        const middle = round((startY + y) / 2);
        return [
          {
            serverId,
            path: `M${x} ${y} C${x} ${middle} ${planet.x} ${middle} ${planet.x} ${startY}`,
          },
        ];
      }),
    };
  });
}
