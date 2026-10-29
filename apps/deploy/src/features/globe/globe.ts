import { isLand } from "~/features/globe/continents";

export interface GlobeLocation {
  code: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  // Servers plus databases in this location. Each one orbits the marker.
  satellites: number;
}

// Hex approximations of the DESIGN.md tokens. three.js cannot read oklch CSS variables.
export const GLOBE_COLORS = {
  ion: "#3fe9c9",
  flare: "#f4b54c",
  land: "#8aa2c8",
  graticule: "#5b6f93",
  atmosphere: "#2fd6c0",
} as const;

export const MAX_VISIBLE_SATELLITES = 12;

// FSN and NBG sit 1.5° apart. Their labels go to opposite sides so they do not overlap.
export const LABEL_SIDE: Record<string, "left" | "right"> = {
  nbg1: "left",
  hil: "left",
};

export function latLngToXyz(lat: number, lng: number, radius: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ] as const;
}

// Evenly spread points on the sphere (Fibonacci lattice), kept only where there is land.
export function landPointsOnSphere(count: number, radius: number) {
  const positions: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const lat = (Math.asin(y) * 180) / Math.PI;
    const lng = (((((i * golden * 180) / Math.PI) % 360) + 360) % 360) - 180;
    if (isLand(lat, lng)) positions.push(...latLngToXyz(lat, lng, radius));
  }
  return new Float32Array(positions);
}

export const FLAT_MAP: {
  width: number;
  height: number;
  north: number;
  south: number;
} = {
  width: 360,
  height: 150,
  // Latitude range shown on the flat map. Polar regions add nothing here.
  north: 78,
  south: -58,
};

export function projectFlat(lat: number, lng: number) {
  const { width, height, north, south } = FLAT_MAP;
  return {
    x: ((lng + 180) / 360) * width,
    y: ((north - lat) / (north - south)) * height,
  };
}

// One SVG path of zero-length round-capped segments. One element instead of thousands of circles.
export function flatLandDotsPath(stepDegrees: number) {
  const parts: string[] = [];
  for (let lat = FLAT_MAP.north; lat >= FLAT_MAP.south; lat -= stepDegrees) {
    for (let lng = -180 + stepDegrees / 2; lng < 180; lng += stepDegrees) {
      if (!isLand(lat, lng)) continue;
      const { x, y } = projectFlat(lat, lng);
      parts.push(`M${x.toFixed(1)} ${y.toFixed(1)}h0`);
    }
  }
  return parts.join("");
}
