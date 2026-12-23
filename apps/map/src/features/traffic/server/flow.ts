import type {
  FlowLevel,
  FlowSegment,
  LngLat,
} from "~/features/traffic/road-event";
import { bearing, cumulativeDistances, pointAlong } from "@soroi/map-nav";

// Traffic speed by road piece. Every matched drive (a bus, a phone) is cut into pieces of
// about 40 m. A piece's grid cell and direction is its key, so drives over the same road
// add to the same piece in each direction.

const PIECE_METRES = 40;
const CELL_LAT = 0.00036;
const CELL_LNG = 0.0007;
const KEEP_MS = 15 * 60_000;
const JAM_BELOW = 0.3;
const SLOW_BELOW = 0.6;

type Observation = { ratio: number; time: number; vehicle: string };
type Piece = { line: LngLat[]; observations: Observation[] };

export type FlowStore = Map<string, Piece>;

export function createFlowStore(): FlowStore {
  return new Map();
}

export function splitLine(
  line: LngLat[],
  pieceMetres = PIECE_METRES,
): LngLat[][] {
  const cumulative = cumulativeDistances(line);
  const total = cumulative.at(-1) ?? 0;
  const count = Math.max(1, Math.round(total / pieceMetres));
  const pieces: LngLat[][] = [];
  for (let i = 0; i < count; i++) {
    const start = pointAlong(line, cumulative, (total * i) / count);
    const end = pointAlong(line, cumulative, (total * (i + 1)) / count);
    const inner = line.slice(start.index + 1, end.index + 1);
    pieces.push([start.point, ...inner, end.point]);
  }
  return pieces;
}

export function pieceKey(piece: LngLat[]): string {
  const a = piece[0]!;
  const b = piece.at(-1)!;
  const mid: LngLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const direction = Math.round(bearing(a, b) / 45) % 8;
  return `${Math.round(mid[0] / CELL_LNG)}:${Math.round(mid[1] / CELL_LAT)}:${direction}`;
}

/** Adds one drive over `line` at `ratio` of the free-flow speed. */
export function observe(
  store: FlowStore,
  line: LngLat[],
  ratio: number,
  vehicle: string,
  time: number,
) {
  const clamped = Math.max(0, Math.min(1, ratio));
  for (const piece of splitLine(line)) {
    const key = pieceKey(piece);
    const entry = store.get(key) ?? { line: piece, observations: [] };
    entry.line = piece;
    entry.observations.push({ ratio: clamped, time, vehicle });
    store.set(key, entry);
  }
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function levelOf(ratio: number): FlowLevel | null {
  if (ratio < JAM_BELOW) return "jam";
  if (ratio < SLOW_BELOW) return "slow";
  return null;
}

/**
 * The pieces that are slow now. A piece needs two drives by different vehicles, so one bus
 * that waits at a light does not paint the street red.
 */
export function currentFlow(store: FlowStore, now: number): FlowSegment[] {
  const out: FlowSegment[] = [];
  for (const [key, piece] of store) {
    piece.observations = piece.observations.filter(
      (o) => now - o.time <= KEEP_MS,
    );
    if (!piece.observations.length) {
      store.delete(key);
      continue;
    }
    const vehicles = new Set(piece.observations.map((o) => o.vehicle));
    if (vehicles.size < 2) continue;
    const ratio = median(piece.observations.map((o) => o.ratio));
    const level = levelOf(ratio);
    if (level)
      out.push({
        line: piece.line,
        level,
        ratio,
        observations: piece.observations.length,
      });
  }
  return out;
}
