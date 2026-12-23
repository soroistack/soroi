import type { Graph } from "~/features/routing/server/graph";
import type {
  FlowSegment,
  LngLat,
  RoadEvent,
} from "~/features/traffic/road-event";
import { turnDelta } from "~/features/routing/server/search";
import { edgesNear } from "~/features/routing/server/snap";

// Traffic reaches the router as a cost factor per road direction. Each slow or closed line
// is sampled every few metres, and each sample marks the car roads next to it that run the
// same way. A road gets the factor in proportion to how much of it the line covers.

const SAMPLE_METRES = 15;
const NEAR_METRES = 12;
// A road runs "the same way" when its bearing is within this many degrees of the line's.
const SAME_WAY = 40;
const CACHE_MS = 20_000;

const SPEED_SHARE = {
  closed: 0.02,
  jam: 0.25,
  slow: 0.5,
  limited: 0.7,
} as const;

type Level = keyof typeof SPEED_SHARE;
type Cover = Map<number, { metres: number; share: number }>;

function bearing(a: LngLat, b: LngLat) {
  const scale = Math.cos((a[1] * Math.PI) / 180);
  const angle = Math.atan2((b[0] - a[0]) * scale, b[1] - a[1]);
  return ((angle * 180) / Math.PI + 360) % 360;
}

function metres(a: LngLat, b: LngLat) {
  const scale = Math.cos((a[1] * Math.PI) / 180);
  return Math.hypot((b[0] - a[0]) * scale, b[1] - a[1]) * 111_320;
}

function mark(
  graph: Graph,
  cover: Cover,
  line: LngLat[],
  level: Level,
  bothWays: boolean,
) {
  const share = SPEED_SHARE[level];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const length = metres(a, b);
    if (length === 0) continue;
    const heading = bearing(a, b);
    const samples = Math.max(1, Math.round(length / SAMPLE_METRES));
    const step = length / samples;
    for (let k = 0; k < samples; k++) {
      const t = (k + 0.5) / samples;
      const point: LngLat = [
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
      ];
      const near = edgesNear(
        graph,
        point,
        NEAR_METRES,
        (edge) => graph.carFwd[edge]! > 0 || graph.carBwd[edge]! > 0,
      );
      for (const road of near) {
        const delta = Math.abs(turnDelta(road.bearing, heading));
        const states =
          delta < SAME_WAY
            ? [road.edge * 2]
            : delta > 180 - SAME_WAY
              ? [road.edge * 2 + 1]
              : [];
        if (bothWays && states.length)
          states.splice(0, 1, road.edge * 2, road.edge * 2 + 1);
        for (const state of states) {
          const entry = cover.get(state) ?? { metres: 0, share };
          entry.metres += step;
          entry.share = Math.min(entry.share, share);
          cover.set(state, entry);
        }
      }
    }
  }
}

/** Cost factor by road direction: 1 is clear, 50 is closed along the whole road. */
export function trafficFactors(
  graph: Graph,
  events: RoadEvent[],
  flow: FlowSegment[],
): Map<number, number> {
  const cover: Cover = new Map();
  for (const event of events) {
    if (!event.line) continue;
    if (event.kind === "closure")
      mark(graph, cover, event.line, "closed", true);
    if (event.kind === "speed-limited" || event.kind === "one-way-closed")
      mark(graph, cover, event.line, "limited", true);
  }
  for (const segment of flow)
    mark(graph, cover, segment.line, segment.level, false);

  const factors = new Map<number, number>();
  for (const [state, { metres: covered, share }] of cover) {
    const part = Math.min(1, covered / graph.edgeLength[state >>> 1]!);
    factors.set(state, 1 + part * (1 / share - 1));
  }
  return factors;
}

let cached: { graph: Graph; at: number; factors: Map<number, number> } | null =
  null;

/** `trafficFactors`, worked out at most every 20 s. Feeds change slower than that. */
export function currentTrafficFactors(
  graph: Graph,
  events: RoadEvent[],
  flow: () => FlowSegment[],
) {
  const now = Date.now();
  if (cached && cached.graph === graph && now - cached.at < CACHE_MS)
    return cached.factors;
  const factors = trafficFactors(graph, events, flow());
  cached = { graph, at: now, factors };
  return factors;
}
