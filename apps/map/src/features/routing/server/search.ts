import type { TravelMode } from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import type { Snap } from "~/features/routing/server/snap";
import {
  bearingIn,
  bearingOut,
  headNode,
  NODE_CAR_BARRIER,
  restrictionKey,
  stateSpeed,
} from "~/features/routing/server/graph";

// A* over states (an edge in one direction), so turn restrictions and U-turn rules apply.
// Costs are seconds. The estimate is the straight distance at the mode's top speed; traffic
// and penalties only add cost, so the first route found is the best one.

export type Weights = {
  mode: TravelMode;
  // Traffic: cost factor by state, 1 or more.
  slow?: Map<number, number>;
  // Alternatives: cost factor by edge for roads an earlier route used.
  penalty?: Map<number, number>;
  // The driver's heading at the start. Starting the other way costs HEADING_PENALTY.
  heading?: number;
};

/** Part of a state: fractions along its direction, 0 at the tail node, 1 at the head. */
export type Piece = { state: number; from: number; to: number };

const HEADING_PENALTY = 120;
const MAX_SETTLED = 3_000_000;

export function turnDelta(a: number, b: number) {
  return ((b - a + 540) % 360) - 180;
}

/** Seconds for a turn from state `s` into state `t`. Plain bends where no road meets cost nothing. */
export function turnCost(graph: Graph, s: number, t: number, mode: TravelMode) {
  if (s >>> 1 === t >>> 1) return mode === "car" ? 20 : 5;
  const node = headNode(graph, s);
  const degree = graph.adjOffsets[node + 1]! - graph.adjOffsets[node]!;
  if (degree <= 2 || mode === "foot") return 0;
  const delta = turnDelta(bearingIn(graph, s), bearingOut(graph, t));
  const size = Math.abs(delta);
  if (size < 30) return 0;
  if (size > 150) return mode === "car" ? 20 : 5;
  // Right turns are quick. Left turns wait for oncoming traffic.
  if (delta > 0) return mode === "car" ? 2 : 1;
  return mode === "car" ? 5 : 2;
}

export function fullCost(graph: Graph, state: number, weights: Weights) {
  const speed = stateSpeed(graph, state, weights.mode);
  if (!speed) return Infinity;
  const edge = state >>> 1;
  return (
    (graph.edgeLength[edge]! / (speed / 3.6)) *
    (weights.slow?.get(state) ?? 1) *
    (weights.penalty?.get(edge) ?? 1)
  );
}

/** A snap's position along a state's direction. */
export function along(snap: Snap, state: number) {
  return state & 1 ? 1 - snap.fraction : snap.fraction;
}

type Buffers = {
  dist: Float64Array;
  parent: Int32Array;
  stamp: Uint32Array;
  generation: number;
};

const buffers = new WeakMap<Graph, Buffers>();

function buffersFor(graph: Graph): Buffers {
  let b = buffers.get(graph);
  if (!b) {
    const n = graph.edgeCount * 2;
    b = {
      dist: new Float64Array(n),
      parent: new Int32Array(n),
      stamp: new Uint32Array(n),
      generation: 0,
    };
    buffers.set(graph, b);
  }
  b.generation++;
  return b;
}

// A binary heap of states keyed by estimated total cost.
function createHeap() {
  const keys: number[] = [];
  const items: number[] = [];
  return {
    get size() {
      return keys.length;
    },
    push(key: number, item: number) {
      let i = keys.length;
      keys.push(key);
      items.push(item);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (keys[p]! <= key) break;
        keys[i] = keys[p]!;
        items[i] = items[p]!;
        i = p;
      }
      keys[i] = key;
      items[i] = item;
    },
    pop(): [number, number] {
      const top: [number, number] = [keys[0]!, items[0]!];
      const lastKey = keys.pop()!;
      const lastItem = items.pop()!;
      const n = keys.length;
      if (n) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= n) break;
          if (c + 1 < n && keys[c + 1]! < keys[c]!) c++;
          if (keys[c]! >= lastKey) break;
          keys[i] = keys[c]!;
          items[i] = items[c]!;
          i = c;
        }
        keys[i] = lastKey;
        items[i] = lastItem;
      }
      return top;
    },
  };
}

function headingCost(state: number, start: Snap, weights: Weights) {
  if (weights.heading === undefined) return 0;
  const bearing = state & 1 ? (start.bearing + 180) % 360 : start.bearing;
  return Math.abs(turnDelta(weights.heading, bearing)) > 90
    ? HEADING_PENALTY
    : 0;
}

/** The cheapest way from one snapped point to another, or null when none exists. */
export function search(
  graph: Graph,
  start: Snap,
  goal: Snap,
  weights: Weights,
): { pieces: Piece[]; cost: number } | null {
  const { mode } = weights;
  const { dist, parent, stamp, generation } = buffersFor(graph);
  const heap = createHeap();
  const scale = Math.cos((goal.point[1] * Math.PI) / 180);
  const topSpeed = graph.topSpeed[mode];
  const estimate = (node: number) => {
    const dx = (graph.nodeLon[node]! / 1e7 - goal.point[0]) * scale;
    const dy = graph.nodeLat[node]! / 1e7 - goal.point[1];
    return (Math.hypot(dx, dy) * 111_320) / topSpeed;
  };

  let bestCost = Infinity;
  let best: Piece[] = [];
  let bestEntry = -1;
  let bestParent = -1;

  for (const dir of [0, 1]) {
    const s = start.edge * 2 + dir;
    const cost = fullCost(graph, s, weights);
    if (!Number.isFinite(cost)) continue;
    const a = along(start, s);
    const penalty = headingCost(s, start, weights);
    if (start.edge === goal.edge) {
      const b = along(goal, s);
      if (b >= a && (b - a) * cost + penalty < bestCost) {
        bestCost = (b - a) * cost + penalty;
        best = [{ state: s, from: a, to: b }];
      }
    }
    const g = (1 - a) * cost + penalty;
    dist[s] = g;
    parent[s] = -1;
    stamp[s] = generation;
    heap.push(g + estimate(headNode(graph, s)), s);
  }

  let settled = 0;
  while (heap.size) {
    const [key, s] = heap.pop();
    if (key >= bestCost) break;
    const node = headNode(graph, s);
    if (key > dist[s]! + estimate(node) + 1e-6) continue;
    if (++settled > MAX_SETTLED) break;
    if (mode === "car" && graph.nodeFlags[node]! & NODE_CAR_BARRIER) continue;
    const rule =
      mode === "car"
        ? graph.restrictions.get(restrictionKey(s >>> 1, node))
        : undefined;
    const first = graph.adjOffsets[node]!;
    const last = graph.adjOffsets[node + 1]!;
    for (let i = first; i < last; i++) {
      const t = graph.adjStates[i]!;
      const edge = t >>> 1;
      if (edge === s >>> 1 && last - first > 1) continue;
      if (rule) {
        if (rule.only !== null && edge !== rule.only) continue;
        if (rule.banned.includes(edge)) continue;
      }
      const cost = fullCost(graph, t, weights);
      if (!Number.isFinite(cost)) continue;
      const base = dist[s]! + turnCost(graph, s, t, mode);
      if (edge === goal.edge) {
        const total = base + along(goal, t) * cost;
        if (total < bestCost) {
          bestCost = total;
          bestEntry = t;
          bestParent = s;
          best = [];
        }
        continue;
      }
      const g = base + cost;
      if (stamp[t] !== generation || g < dist[t]!) {
        dist[t] = g;
        parent[t] = s;
        stamp[t] = generation;
        heap.push(g + estimate(headNode(graph, t)), t);
      }
    }
  }

  if (!Number.isFinite(bestCost)) return null;
  if (bestEntry < 0) return { pieces: best, cost: bestCost };
  const pieces: Piece[] = [
    { state: bestEntry, from: 0, to: along(goal, bestEntry) },
  ];
  for (let s = bestParent; s !== -1; s = parent[s]!) {
    pieces.push({
      state: s,
      from: parent[s] === -1 ? along(start, s) : 0,
      to: 1,
    });
  }
  return { pieces: pieces.reverse(), cost: bestCost };
}
