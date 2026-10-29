import { describe, expect, it } from "vitest";
import { isLand } from "~/features/globe/continents";
import {
  flatLandDotsPath,
  latLngToXyz,
  projectFlat,
} from "~/features/globe/globe";
import { LOCATIONS } from "~/features/locations/locations";

describe("globe geometry", () => {
  it("places every Hetzner location on land", () => {
    for (const location of LOCATIONS) {
      expect(isLand(location.lat, location.lng), location.code).toBe(true);
    }
  });

  it("keeps open ocean as water", () => {
    expect(isLand(30, -40)).toBe(false);
    expect(isLand(-20, -120)).toBe(false);
  });

  it("puts points on the sphere radius", () => {
    const [x, y, z] = latLngToXyz(50, 12, 2);
    expect(Math.hypot(x, y, z)).toBeCloseTo(2);
    expect(latLngToXyz(90, 0, 1)[1]).toBeCloseTo(1);
  });

  it("projects the flat map west to east and north to south", () => {
    const hil = projectFlat(45.52, -122.99);
    const sin = projectFlat(1.35, 103.82);
    expect(hil.x).toBeLessThan(sin.x);
    expect(hil.y).toBeLessThan(sin.y);
  });

  it("builds the dotted land path", () => {
    expect(flatLandDotsPath(5)).toMatch(/^M[\d.]+ [\d.]+h0/);
  });
});
