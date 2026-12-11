import type { LngLat } from "~/features/traffic/road-event";
import { describe, expect, it } from "vitest";
import {
  createFlowStore,
  currentFlow,
  levelOf,
  observe,
  pieceKey,
  splitLine,
} from "~/features/traffic/server/flow";

// Narva mnt, about 400 m east from Viru väljak.
const street: LngLat[] = [
  [24.7535, 59.4365],
  [24.7605, 59.4375],
];

describe("flow", () => {
  it("cuts a line into pieces of about 40 m", () => {
    const pieces = splitLine(street);
    expect(pieces.length).toBeGreaterThanOrEqual(9);
    expect(pieces.length).toBeLessThanOrEqual(11);
    expect(pieces[0]![0]).toEqual(street[0]);
    expect(pieces.at(-1)!.at(-1)).toEqual(street[1]);
  });

  it("gives the two directions of a road their own keys", () => {
    const piece = splitLine(street)[0]!;
    expect(pieceKey(piece)).not.toBe(pieceKey([...piece].reverse()));
  });

  it("marks a road slow only after two vehicles were slow on it", () => {
    const store = createFlowStore();
    observe(store, street, 0.2, "bus:1", 1000);
    expect(currentFlow(store, 2000)).toHaveLength(0);
    observe(store, street, 0.25, "bus:2", 1500);
    const flow = currentFlow(store, 2000);
    expect(flow.length).toBeGreaterThan(5);
    expect(flow.every((segment) => segment.level === "jam")).toBe(true);
  });

  it("forgets drives after 15 minutes", () => {
    const store = createFlowStore();
    observe(store, street, 0.2, "bus:1", 0);
    observe(store, street, 0.2, "bus:2", 0);
    expect(currentFlow(store, 16 * 60_000)).toHaveLength(0);
    expect(store.size).toBe(0);
  });

  it("names the levels", () => {
    expect(levelOf(0.1)).toBe("jam");
    expect(levelOf(0.45)).toBe("slow");
    expect(levelOf(0.9)).toBeNull();
  });
});
