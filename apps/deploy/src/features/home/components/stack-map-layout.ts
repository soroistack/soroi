// Pure geometry for the Home stack map, in a fixed viewBox that CSS scales. Servers are planets
// with their apps as moons. A shared Postgres is a cube satellite on its own ring. A managed
// database is a small planet next to the servers on its private network, tied to them.
// The same input and variant always give the same picture. CSS turns the rings; nothing here
// depends on time, so the server render is final.

export type MapVariant = "wide" | "narrow";
export type PlanetTone = "ion" | "flare" | "danger" | "off";
export type MoonState = "live" | "deploying" | "failed" | "idle";

export interface StackInput {
  servers: readonly {
    id: string;
    name: string;
    status: string;
    memoryGb: number;
    cpuPercent: number | null;
    networks: readonly string[];
    sharedPostgres: boolean;
  }[];
  apps: readonly {
    id: string;
    name: string;
    serverId: string | null;
    cpuPercent: number | null;
    memoryBytes: number | null;
    memoryLimitBytes: number | null;
    state: MoonState;
    // At least one domain serves traffic.
    online: boolean;
  }[];
  databases: readonly {
    id: string;
    name: string;
    status: string;
    networks: readonly string[];
  }[];
  volumes: readonly {
    id: string;
    sizeGb: number;
    serverId: string | null;
  }[];
}

export interface Planet {
  id: string;
  name: string;
  groupId: string;
  x: number;
  y: number;
  r: number;
  // The whole system is the click target, rings and moons included.
  hitR: number;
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
  ring: number;
  // Radians before the ring turns.
  angle0: number;
  r: number;
  hitR: number;
  brightness: number;
  state: MoonState;
  online: boolean;
  // Seconds per turn of its ring.
  period: number;
  // The deploy's flight path while the app deploys.
  launch: string | null;
}

export interface Cube {
  serverId: string;
  cx: number;
  cy: number;
  ring: number;
  angle0: number;
  period: number;
  size: number;
}

export interface DatabasePlanet {
  id: string;
  name: string;
  groupId: string;
  x: number;
  y: number;
  r: number;
  hitR: number;
  tone: PlanetTone;
  labelY: number;
}

export interface Tether {
  databaseId: string;
  serverId: string;
  path: string;
}

export interface DiskArc {
  id: string;
  serverId: string;
  path: string;
}

// The faint outline behind the bodies of one private network, one per row it spans.
export interface NetworkSpan {
  groupId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StackLayout {
  variant: MapVariant;
  width: number;
  height: number;
  planets: Planet[];
  moons: Moon[];
  cubes: Cube[];
  databases: DatabasePlanet[];
  tethers: Tether[];
  diskArcs: DiskArc[];
  networks: NetworkSpan[];
}

export const MAP_WIDTH: Record<MapVariant, number> = { wide: 560, narrow: 360 };

const PAD = 12;
const LABEL_SPACE = 34;
const ROW_GAP = 10;
const GAP_IN_GROUP = 6;
const GAP_BETWEEN_GROUPS = 26;
const RING_GAP = 14;
const MOON_SPACING = 19;
const MAX_RINGS = 5;
const MOON_MAX_R = 7;
const CUBE_SIZE = 6;
const DB_R = 11;
const DISK_GAP = 0.18;
const VISIBLE_DISKS = 3;
// Labels longer than this end in an ellipsis.
export const LABEL_CHARS = 18;
// The inner ring turns once a minute. Outer rings are slower, as real rings are.
const BASE_SPEED = (2 * Math.PI) / 60;

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 100) / 100;
const byName = (
  a: { name: string; id: string },
  b: { name: string; id: string },
) => a.name.localeCompare(b.name, "en") || a.id.localeCompare(b.id);

export function shortLabel(name: string) {
  return name.length > LABEL_CHARS
    ? `${name.slice(0, LABEL_CHARS - 1)}…`
    : name;
}

// Half the width of a 12px label, so neighbours keep their names apart.
function labelHalfWidth(name: string) {
  return Math.min(name.length, LABEL_CHARS) * 3.4 + 4;
}

// A stable number in [0, 1) from an ID, so each server starts its moons at its own angle.
export function phaseOf(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

export function planetRadius(memoryGb: number) {
  const steps = Math.log2(Math.max(1, memoryGb) / 2);
  return round(clamp(15 + steps * 5, 13, 30));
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

export function databaseTone(status: string): PlanetTone {
  if (status === "failed" || status === "error" || status === "degraded") {
    return "danger";
  }
  if (status === "available") return "flare";
  return "off";
}

// Bigger moons use more of their memory limit. Unknown use draws a small moon.
export function moonRadius(
  memoryBytes: number | null,
  memoryLimitBytes: number | null,
) {
  const used =
    memoryBytes !== null && memoryLimitBytes && memoryLimitBytes > 0
      ? clamp(memoryBytes / memoryLimitBytes, 0, 1)
      : 0.15;
  return round(3.5 + (MOON_MAX_R - 3.5) * Math.sqrt(used));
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

// Where a moon or cube sits before its ring turns. The server render draws this.
export function ringPosition(body: {
  cx: number;
  cy: number;
  ring: number;
  angle0: number;
}) {
  return {
    x: round(body.cx + Math.cos(body.angle0) * body.ring),
    y: round(body.cy + Math.sin(body.angle0) * body.ring),
  };
}

// A deploy flies out from the planet rim and curves into its moon's spot. The ring turns the
// whole path with the moon, so the path is fixed. CSS draws it over LAUNCH_SECONDS, again and again.
export const LAUNCH_SECONDS = 2.4;

export function launchPoint(
  moon: Pick<Moon, "cx" | "cy" | "ring" | "angle0">,
  planetR: number,
  progress: number,
) {
  const angle = moon.angle0 - (1 - progress) * 1.2;
  const radius = planetR + (moon.ring - planetR) * progress;
  return {
    x: round(moon.cx + Math.cos(angle) * radius),
    y: round(moon.cy + Math.sin(angle) * radius),
  };
}

export function launchPath(
  moon: Pick<Moon, "cx" | "cy" | "ring" | "angle0">,
  planetR: number,
) {
  return Array.from({ length: 13 }, (_, index) => {
    const point = launchPoint(moon, planetR, index / 12);
    return `${index === 0 ? "M" : "L"}${point.x} ${point.y}`;
  }).join(" ");
}

// The arc of an extra disk on its planet's rim. Bigger disks draw longer arcs.
export function diskSpan(sizeGb: number) {
  return round(
    clamp(0.35 + Math.log2(Math.max(10, sizeGb) / 10) * 0.16, 0.35, 1.1),
  );
}

type ServerInput = StackInput["servers"][number];
type AppInput = StackInput["apps"][number];
type DatabaseInput = StackInput["databases"][number];

interface ServerShape {
  kind: "server";
  server: ServerInput;
  r: number;
  apps: AppInput[];
  rings: number[];
  sizes: number[];
  cubeRing: number | null;
  extent: number;
}

interface DatabaseShape {
  kind: "database";
  database: DatabaseInput;
  extent: number;
}

type Shape = ServerShape | DatabaseShape;

function serverShape(server: ServerInput, apps: AppInput[]): ServerShape {
  const r = planetRadius(server.memoryGb);
  const radii = Array.from(
    { length: MAX_RINGS },
    (_, index) => r + 16 + index * RING_GAP,
  );
  const capacities = radii.map((radius) =>
    Math.max(4, Math.floor((2 * Math.PI * radius) / MOON_SPACING)),
  );
  const sizes = ringSizes(apps.length, capacities);
  const rings = radii.slice(0, Math.max(1, sizes.length)).map(round);
  const outer = rings.at(-1) ?? r;
  const cubeRing = server.sharedPostgres ? round(outer + 12) : null;
  const extent = round(
    Math.max(
      outer + MOON_MAX_R + 3,
      (cubeRing ?? 0) + CUBE_SIZE + 3,
      labelHalfWidth(server.name),
    ),
  );
  return { kind: "server", server, r, apps, rings, sizes, cubeRing, extent };
}

// Servers and databases that share a private network form one group. Others stand alone.
export function groupByNetwork(
  input: Pick<StackInput, "servers" | "databases">,
) {
  const nodes = [
    ...[...input.servers].sort(byName).map((server) => ({
      id: server.id,
      kind: "server" as const,
      networks: server.networks,
    })),
    ...[...input.databases].sort(byName).map((database) => ({
      id: database.id,
      kind: "database" as const,
      networks: database.networks,
    })),
  ];
  const parent = nodes.map((_, index) => index);
  const find = (index: number): number => {
    let at = index;
    while (parent[at] !== at) at = parent[at] ?? at;
    return at;
  };
  const owner = new Map<string, number>();
  nodes.forEach((node, index) => {
    for (const net of node.networks) {
      const first = owner.get(net);
      if (first === undefined) owner.set(net, index);
      else parent[find(index)] = find(first);
    }
  });
  const groups = new Map<number, string[]>();
  nodes.forEach((node, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) ?? []), node.id]);
  });
  // Nodes are sorted servers first, so a group's order follows its first server.
  return [...groups.values()];
}

export function layoutStackMap(
  input: StackInput,
  variant: MapVariant,
): StackLayout {
  const width = MAP_WIDTH[variant];
  const empty: StackLayout = {
    variant,
    width,
    height: 0,
    planets: [],
    moons: [],
    cubes: [],
    databases: [],
    tethers: [],
    diskArcs: [],
    networks: [],
  };
  if (input.servers.length === 0 && input.databases.length === 0) return empty;

  const appsByServer = new Map<string, AppInput[]>();
  for (const app of input.apps) {
    if (!app.serverId) continue;
    appsByServer.set(app.serverId, [
      ...(appsByServer.get(app.serverId) ?? []),
      app,
    ]);
  }
  const shapeOf = new Map<string, Shape>();
  for (const server of input.servers) {
    const apps = [...(appsByServer.get(server.id) ?? [])].sort(byName);
    shapeOf.set(server.id, serverShape(server, apps));
  }
  for (const database of input.databases) {
    shapeOf.set(database.id, {
      kind: "database",
      database,
      extent: round(Math.max(DB_R + 10, labelHalfWidth(database.name))),
    });
  }

  // Flow the groups into rows. A group stays together unless it alone is wider than a row.
  const groups = groupByNetwork(input);
  const usable = width - PAD * 2;
  interface Placed {
    shape: Shape;
    groupId: string;
    left: number;
  }
  const rows: Placed[][] = [[]];
  let cursor = 0;
  const rowIsEmpty = () => (rows.at(-1)?.length ?? 0) === 0;
  const newRow = () => {
    rows.push([]);
    cursor = 0;
  };
  const groupSize = new Map<string, number>();
  groups.forEach((ids, groupIndex) => {
    const groupId = `group-${groupIndex}`;
    groupSize.set(groupId, ids.length);
    const shapes = ids.flatMap((id) => {
      const shape = shapeOf.get(id);
      return shape ? [shape] : [];
    });
    const groupWidth =
      shapes.reduce((sum, shape) => sum + shape.extent * 2, 0) +
      GAP_IN_GROUP * (shapes.length - 1);
    if (!rowIsEmpty() && cursor + GAP_BETWEEN_GROUPS + groupWidth > usable) {
      newRow();
    }
    shapes.forEach((shape, index) => {
      let gap = index === 0 ? GAP_BETWEEN_GROUPS : GAP_IN_GROUP;
      if (!rowIsEmpty() && cursor + gap + shape.extent * 2 > usable) newRow();
      if (rowIsEmpty()) gap = 0;
      const left = cursor + gap;
      rows.at(-1)?.push({ shape, groupId, left });
      cursor = left + shape.extent * 2;
    });
  });

  const planets: Planet[] = [];
  const moons: Moon[] = [];
  const cubes: Cube[] = [];
  const databases: DatabasePlanet[] = [];
  const networks: NetworkSpan[] = [];
  const centers = new Map<string, { x: number; y: number; r: number }>();
  const groupOf = new Map<string, string>();
  let top = PAD;
  for (const row of rows.filter((entry) => entry.length > 0)) {
    const rowWidth = Math.max(
      ...row.map((item) => item.left + item.shape.extent * 2),
    );
    const offset = PAD + (usable - rowWidth) / 2;
    const rowExtent = Math.max(...row.map((item) => item.shape.extent));
    const y = round(top + rowExtent);
    for (const item of row) {
      const { shape, groupId } = item;
      const x = round(offset + item.left + shape.extent);
      if (shape.kind === "database") {
        const { database } = shape;
        databases.push({
          id: database.id,
          name: database.name,
          groupId,
          x,
          y,
          r: DB_R,
          hitR: shape.extent,
          tone: databaseTone(database.status),
          labelY: round(y + DB_R + 15),
        });
        centers.set(database.id, { x, y, r: DB_R });
        groupOf.set(database.id, groupId);
        continue;
      }
      const { server, r, rings, sizes, apps, cubeRing } = shape;
      const outer = cubeRing ?? rings.at(-1) ?? r;
      planets.push({
        id: server.id,
        name: server.name,
        groupId,
        x,
        y,
        r,
        hitR: shape.extent,
        glow: planetGlow(server.cpuPercent),
        tone: planetTone(server.status, server.cpuPercent),
        rings,
        labelY: round(y + outer + 15),
      });
      centers.set(server.id, { x, y, r });
      groupOf.set(server.id, groupId);
      const phase = phaseOf(server.id) * 2 * Math.PI;
      let next = 0;
      sizes.forEach((count, ring) => {
        const ringRadius = rings[ring] ?? outer;
        const speed =
          BASE_SPEED * ((rings[0] ?? ringRadius) / ringRadius) ** 1.5;
        for (let slot = 0; slot < count; slot += 1) {
          const app = apps[next];
          next += 1;
          if (!app) continue;
          const moonR = moonRadius(app.memoryBytes, app.memoryLimitBytes);
          const angle0 = round(
            phase + (2 * Math.PI * slot) / count + ring * 0.6,
          );
          moons.push({
            id: app.id,
            name: app.name,
            serverId: server.id,
            cx: x,
            cy: y,
            ring: ringRadius,
            angle0,
            period: round((2 * Math.PI) / speed),
            launch:
              app.state === "deploying"
                ? launchPath({ cx: x, cy: y, ring: ringRadius, angle0 }, r)
                : null,
            r: moonR,
            hitR: round(Math.max(moonR + 5, 10)),
            brightness: moonBrightness(app.cpuPercent),
            state: app.state,
            online: app.online,
          });
        }
      });
      if (cubeRing !== null) {
        cubes.push({
          serverId: server.id,
          cx: x,
          cy: y,
          ring: cubeRing,
          angle0: round(phase + Math.PI * 0.85),
          period: round((2 * Math.PI) / (BASE_SPEED * 0.45)),
          size: CUBE_SIZE,
        });
      }
    }
    // One outline per network group in this row, around its members' bodies.
    const inRow = new Map<string, Placed[]>();
    for (const item of row) {
      inRow.set(item.groupId, [...(inRow.get(item.groupId) ?? []), item]);
    }
    for (const [groupId, items] of inRow) {
      const networked = items.some((item) =>
        item.shape.kind === "server"
          ? item.shape.server.networks.length > 0
          : item.shape.database.networks.length > 0,
      );
      if (!networked || (groupSize.get(groupId) ?? 0) < 2) continue;
      const first = items[0];
      const last = items.at(-1);
      if (!first || !last) continue;
      networks.push({
        groupId,
        x: round(offset + first.left - 4),
        y: round(top - 4),
        width: round(last.left + last.shape.extent * 2 - first.left + 8),
        height: round(rowExtent * 2 + LABEL_SPACE + 4),
      });
    }
    top += rowExtent * 2 + LABEL_SPACE + ROW_GAP;
  }

  const tethers = tethersOf(input, centers, groupOf);
  const diskArcs = diskArcsOf(input, centers);
  const height = round(top - ROW_GAP + PAD);
  return {
    variant,
    width,
    height,
    planets,
    moons,
    cubes,
    databases,
    tethers,
    diskArcs,
    networks,
  };
}

// A faint line from each managed database to every server on its private network.
function tethersOf(
  input: StackInput,
  centers: Map<string, { x: number; y: number; r: number }>,
  groupOf: Map<string, string>,
): Tether[] {
  const tethers: Tether[] = [];
  for (const database of [...input.databases].sort(byName)) {
    const from = centers.get(database.id);
    if (!from) continue;
    for (const server of [...input.servers].sort(byName)) {
      const to = centers.get(server.id);
      const shared = server.networks.some((net) =>
        database.networks.includes(net),
      );
      if (!to || !shared) continue;
      if (groupOf.get(server.id) !== groupOf.get(database.id)) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy) || 1;
      const start = {
        x: from.x + (dx / length) * from.r,
        y: from.y + (dy / length) * from.r,
      };
      const end = {
        x: to.x - (dx / length) * to.r,
        y: to.y - (dy / length) * to.r,
      };
      // The line sags a little, so it reads as a tether and clears the planet's label.
      const sag = Math.min(28, length * 0.12);
      const control = {
        x: (start.x + end.x) / 2,
        y: (start.y + end.y) / 2 + sag,
      };
      tethers.push({
        databaseId: database.id,
        serverId: server.id,
        path: `M${round(start.x)} ${round(start.y)} Q${round(control.x)} ${round(control.y)} ${round(end.x)} ${round(end.y)}`,
      });
    }
  }
  return tethers;
}

// Extra disks hug their planet as short arcs, at most three per planet.
function diskArcsOf(
  input: StackInput,
  centers: Map<string, { x: number; y: number; r: number }>,
): DiskArc[] {
  const arcs: DiskArc[] = [];
  const byServer = new Map<string, StackInput["volumes"][number][]>();
  for (const volume of input.volumes) {
    if (!volume.serverId) continue;
    byServer.set(volume.serverId, [
      ...(byServer.get(volume.serverId) ?? []),
      volume,
    ]);
  }
  for (const [serverId, volumes] of byServer) {
    const center = centers.get(serverId);
    if (!center) continue;
    const radius = center.r + 4;
    let angle = Math.PI * 0.62;
    for (const volume of [...volumes]
      .sort((a, b) => b.sizeGb - a.sizeGb || a.id.localeCompare(b.id))
      .slice(0, VISIBLE_DISKS)) {
      const span = diskSpan(volume.sizeGb);
      const start = {
        x: center.x + Math.cos(angle) * radius,
        y: center.y + Math.sin(angle) * radius,
      };
      const endAngle = angle + span;
      const end = {
        x: center.x + Math.cos(endAngle) * radius,
        y: center.y + Math.sin(endAngle) * radius,
      };
      arcs.push({
        id: volume.id,
        serverId,
        path: `M${round(start.x)} ${round(start.y)} A${radius} ${radius} 0 0 1 ${round(end.x)} ${round(end.y)}`,
      });
      angle = endAngle + DISK_GAP;
    }
  }
  return arcs.sort((a, b) => a.id.localeCompare(b.id));
}
