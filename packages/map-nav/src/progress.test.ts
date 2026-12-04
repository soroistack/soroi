import { describe, expect, it } from "vitest";

import type { NavRoute } from "./route";
import { createTracker, updateTracker } from "./progress";
import { prepareRoute } from "./route";
import { simulateDrive } from "./simulate";

// An L-shaped drive in Tallinn: 1.1 km east, then 550 m north.
const route: NavRoute = {
  mode: "car",
  coordinates: [
    [24.7, 59.43],
    [24.71, 59.43],
    [24.72, 59.43],
    [24.72, 59.435],
  ],
  distance: 1700,
  duration: 150,
  durationFreeFlow: 120,
  maneuvers: [
    {
      type: "depart",
      street: "Narva mnt",
      at: 0,
      distance: 1134,
      duration: 100,
    },
    { type: "left", street: "Pirita tee", at: 2, distance: 556, duration: 50 },
    { type: "arrive", street: "", at: 3, distance: 0, duration: 0 },
  ],
  speedLimits: [
    { from: 0, to: 2, kmh: 50 },
    { from: 2, to: 3, kmh: 40 },
  ],
  cameras: [{ position: [24.719, 59.4301], kmh: 50 }],
};

describe("updateTracker", () => {
  it("speaks the first step, the turn, the camera and the arrival once each", () => {
    const tracker = createTracker(prepareRoute(route), "et");
    const prompts: string[] = [];
    let last;
    for (const fix of simulateDrive(tracker.route)) {
      last = updateTracker(tracker, fix);
      if (last.prompt) prompts.push(last.prompt);
    }
    expect(prompts[0]).toBe("Alusta sõitu, Narva mnt");
    expect(prompts).toContain("Kiiruskaamera, piirkiirus 50");
    expect(
      prompts.filter((p) => p.includes("pööra vasakule, Pirita tee")),
    ).toHaveLength(2);
    expect(prompts.at(-1)).toContain("oled kohal");
    expect(last?.arrived).toBe(true);
    expect(last?.remainingDuration).toBe(0);
  });

  it("knows the next turn, the distance to it and the speed limit", () => {
    const tracker = createTracker(prepareRoute(route), "en");
    const update = updateTracker(tracker, {
      position: [24.705, 59.4301],
      time: 0,
    });
    expect(update.next?.type).toBe("left");
    expect(update.distanceToNext).toBeGreaterThan(800);
    expect(update.distanceToNext).toBeLessThan(900);
    expect(update.speedLimit).toBe(50);
    expect(update.offRoute).toBe(false);
  });

  it("asks for a new route after four seconds off the route", () => {
    const tracker = createTracker(prepareRoute(route), "en");
    updateTracker(tracker, { position: [24.705, 59.43], time: 0 });
    const away: [number, number] = [24.706, 59.4325];
    expect(updateTracker(tracker, { position: away, time: 1000 }).reroute).toBe(
      false,
    );
    const later = updateTracker(tracker, { position: away, time: 5000 });
    expect(later.offRoute).toBe(true);
    expect(later.reroute).toBe(true);
  });

  it("never moves progress back on GPS jitter", () => {
    const tracker = createTracker(prepareRoute(route), "en");
    const ahead = updateTracker(tracker, { position: [24.71, 59.43], time: 0 });
    const behind = updateTracker(tracker, {
      position: [24.7095, 59.43],
      time: 1000,
    });
    expect(behind.along).toBe(ahead.along);
  });
});
