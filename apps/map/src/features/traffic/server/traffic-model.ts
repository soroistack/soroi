import type {
  FlowSegment,
  LngLat,
  RoadEvent,
} from "~/features/traffic/road-event";

// Traffic reaches GraphHopper as a custom model: one multipolygon per speed class, made of
// thin boxes around the slow or closed stretches. A box also covers a few metres of every
// road that crosses it, which costs a crossing car about a second.

const HALF_WIDTH_METRES = 7;

type Polygon = LngLat[][];

function boxes(line: LngLat[]): Polygon[] {
  const out: Polygon[] = [];
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    const scale = Math.cos((ay * Math.PI) / 180);
    const dx = (bx - ax) * scale;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length === 0) continue;
    const off = HALF_WIDTH_METRES / 111_320;
    const nx = (-dy / length) * off;
    const ny = (dx / length) * off;
    const ox = nx / scale;
    // Ends reach out a little too, so boxes of one line overlap at the bends.
    const ex = ((dx / length) * off) / scale;
    const ey = (dy / length) * off;
    out.push([
      [
        [ax - ox - ex, ay - ny - ey],
        [bx - ox + ex, by - ny + ey],
        [bx + ox + ex, by + ny + ey],
        [ax + ox - ex, ay + ny - ey],
        [ax - ox - ex, ay - ny - ey],
      ],
    ]);
  }
  return out;
}

const CLASSES = [
  { id: "closed", factor: "0.02" },
  { id: "jam", factor: "0.25" },
  { id: "slow", factor: "0.5" },
  { id: "limited", factor: "0.7" },
] as const;

type ClassId = (typeof CLASSES)[number]["id"];

export type TrafficModel = {
  areas: {
    type: "FeatureCollection";
    features: {
      type: "Feature";
      id: ClassId;
      properties: object;
      geometry: { type: "MultiPolygon"; coordinates: Polygon[] };
    }[];
  };
  speed: { if: string; multiply_by: string }[];
};

/** The custom model for car routes, or null when the roads are clear. */
export function trafficModel(
  events: RoadEvent[],
  flow: FlowSegment[],
): TrafficModel | null {
  const polygons: Record<ClassId, Polygon[]> = {
    closed: [],
    jam: [],
    slow: [],
    limited: [],
  };
  for (const event of events) {
    if (!event.line) continue;
    if (event.kind === "closure") polygons.closed.push(...boxes(event.line));
    if (event.kind === "speed-limited" || event.kind === "one-way-closed")
      polygons.limited.push(...boxes(event.line));
  }
  for (const segment of flow)
    polygons[segment.level].push(...boxes(segment.line));

  const used = CLASSES.filter((c) => polygons[c.id].length);
  if (!used.length) return null;
  return {
    areas: {
      type: "FeatureCollection",
      features: used.map((c) => ({
        type: "Feature",
        id: c.id,
        properties: {},
        geometry: { type: "MultiPolygon", coordinates: polygons[c.id] },
      })),
    },
    speed: used.map((c) => ({ if: `in_${c.id}`, multiply_by: c.factor })),
  };
}
