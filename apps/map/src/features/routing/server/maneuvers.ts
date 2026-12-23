import type { Maneuver, ManeuverType, TravelMode } from "@soroi/map-nav";
import type { Graph } from "~/features/routing/server/graph";
import type { Step } from "~/features/routing/server/route";
import {
  bearingIn,
  bearingOut,
  FLAG_LINK,
  FLAG_ROUNDABOUT,
  headNode,
  stateSpeed,
} from "~/features/routing/server/graph";
import { turnDelta } from "~/features/routing/server/search";

function turnType(delta: number, ramp: boolean): ManeuverType {
  const size = Math.abs(delta);
  const side = delta > 0 ? "right" : "left";
  if (ramp && size < 50) return `keep-${side}`;
  if (size < 25) return "continue";
  if (size < 50) return `slight-${side}`;
  if (size < 135) return side;
  if (size < 170) return `sharp-${side}`;
  return "uturn";
}

/** Roads out of a roundabout node that a mode may take. */
function exitsAt(graph: Graph, node: number, mode: TravelMode) {
  let count = 0;
  for (let i = graph.adjOffsets[node]!; i < graph.adjOffsets[node + 1]!; i++) {
    const state = graph.adjStates[i]!;
    const roundabout = graph.flags[state >>> 1]! & FLAG_ROUNDABOUT;
    if (!roundabout && stateSpeed(graph, state, mode) > 0) count++;
  }
  return count;
}

/**
 * Turn-by-turn steps. A new step starts at a turn, at a change of street name, at a stop,
 * and at a roundabout, which counts the exits up to the one taken.
 */
export function maneuvers(
  graph: Graph,
  steps: Step[],
  mode: TravelMode,
  lastIndex: number,
): Maneuver[] {
  if (!steps.length) return [];
  const name = (step: Step) =>
    graph.names[graph.edgeName[step.state >>> 1]!] ?? "";
  const flag = (step: Step | undefined, bit: number) =>
    step ? (graph.flags[step.state >>> 1]! & bit) !== 0 : false;
  const out: Maneuver[] = [];
  const add = (
    type: ManeuverType,
    step: Step,
    street = name(step),
    exit?: number,
  ) =>
    out.push({
      type,
      street,
      ...(exit ? { exit } : {}),
      at: step.start,
      distance: 0,
      duration: 0,
    });

  add("depart", steps[0]!);
  let i = 1;
  while (i < steps.length) {
    const previous = steps[i - 1]!;
    const step = steps[i]!;
    if (step.afterStop) {
      add("continue", step);
      i++;
      continue;
    }
    if (flag(step, FLAG_ROUNDABOUT) && !flag(previous, FLAG_ROUNDABOUT)) {
      let exit = 0;
      let j = i;
      while (j < steps.length - 1 && flag(steps[j], FLAG_ROUNDABOUT)) {
        if (!flag(steps[j + 1], FLAG_ROUNDABOUT)) {
          exit++;
          break;
        }
        if (exitsAt(graph, headNode(graph, steps[j]!.state), mode) > 0) exit++;
        j++;
      }
      const leaving = steps[j + 1];
      add(
        "roundabout",
        step,
        leaving ? name(leaving) : name(step),
        Math.max(1, exit),
      );
      i = j + 2;
      continue;
    }
    const delta = turnDelta(
      bearingIn(graph, previous.state),
      bearingOut(graph, step.state),
    );
    const ramp = flag(step, FLAG_LINK) && !flag(previous, FLAG_LINK);
    const type = turnType(delta, ramp);
    const node = headNode(graph, previous.state);
    const degree = graph.adjOffsets[node + 1]! - graph.adjOffsets[node]!;
    const renamed = name(step) !== name(previous);
    const slight = type === "slight-left" || type === "slight-right";
    if (type === "continue" || (slight && !renamed)) {
      if (renamed && name(step)) add("continue", step);
    } else if (degree > 2 || renamed) {
      add(type, step);
    }
    i++;
  }
  out.push({
    type: "arrive",
    street: "",
    at: lastIndex,
    distance: 0,
    duration: 0,
  });

  let current = 0;
  for (const step of steps) {
    while (current + 1 < out.length - 1 && out[current + 1]!.at <= step.start)
      current++;
    out[current]!.distance += step.distance;
    out[current]!.duration += step.duration;
  }
  return withoutTinySteps(out);
}

// A "continue" or slight bend a few metres before the next maneuver only adds noise.
const TINY_METRES = 20;

function withoutTinySteps(list: Maneuver[]): Maneuver[] {
  const out: Maneuver[] = [];
  for (const [i, m] of list.entries()) {
    const minor = m.type === "continue" || m.type.startsWith("slight-");
    const previous = out.at(-1);
    if (minor && previous && i < list.length - 1 && m.distance < TINY_METRES) {
      previous.distance += m.distance;
      previous.duration += m.duration;
      continue;
    }
    out.push(m);
  }
  return out;
}
