import type { LngLat } from "@soroi/map-nav";

import busesCompactDark from "./shots/buses-compact-dark.webp";
import busesCompactLight from "./shots/buses-compact-light.webp";
import busesWideDark from "./shots/buses-wide-dark.webp";
import busesWideLight from "./shots/buses-wide-light.webp";
import gardenCompactDark from "./shots/garden-compact-dark.webp";
import gardenCompactLight from "./shots/garden-compact-light.webp";
import gardenWideDark from "./shots/garden-wide-dark.webp";
import gardenWideLight from "./shots/garden-wide-light.webp";
import kumuCompactDark from "./shots/kumu-compact-dark.webp";
import kumuCompactLight from "./shots/kumu-compact-light.webp";
import kumuWideDark from "./shots/kumu-wide-dark.webp";
import kumuWideLight from "./shots/kumu-wide-light.webp";
import lastCompactDark from "./shots/last-compact-dark.webp";
import lastCompactLight from "./shots/last-compact-light.webp";
import lastWideDark from "./shots/last-wide-dark.webp";
import lastWideLight from "./shots/last-wide-light.webp";
import squareCompactDark from "./shots/square-compact-dark.webp";
import squareCompactLight from "./shots/square-compact-light.webp";
import squareWideDark from "./shots/square-wide-dark.webp";
import squareWideLight from "./shots/square-wide-light.webp";

// A picture of the real map, taken once in Soroi Map. Its centre and zoom say where a
// coordinate lands on it, so routes can be drawn on top without loading a map.
export interface MapView {
  center: LngLat;
  zoom: number;
  width: number;
  height: number;
  light: string;
  dark: string;
}

export interface MapViews {
  wide: MapView;
  compact: MapView;
}

export const mapViews = {
  garden: {
    wide: {
      center: [24.77397, 59.45089],
      zoom: 11.82,
      width: 1472,
      height: 620,
      light: gardenWideLight,
      dark: gardenWideDark,
    },
    compact: {
      center: [24.81286, 59.45157],
      zoom: 11.26,
      width: 720,
      height: 480,
      light: gardenCompactLight,
      dark: gardenCompactDark,
    },
  },
  buses: {
    wide: {
      center: [24.77924, 59.43502],
      zoom: 11.74,
      width: 1152,
      height: 760,
      light: busesWideLight,
      dark: busesWideDark,
    },
    compact: {
      center: [24.82405, 59.45433],
      zoom: 12.04,
      width: 640,
      height: 420,
      light: busesCompactLight,
      dark: busesCompactDark,
    },
  },
  kumu: {
    wide: {
      center: [24.72691, 59.4262],
      zoom: 12.26,
      width: 1152,
      height: 760,
      light: kumuWideLight,
      dark: kumuWideDark,
    },
    compact: {
      center: [24.75816, 59.43973],
      zoom: 12.08,
      width: 640,
      height: 420,
      light: kumuCompactLight,
      dark: kumuCompactDark,
    },
  },
  square: {
    wide: {
      center: [24.7412, 59.43396],
      zoom: 15.1,
      width: 1152,
      height: 760,
      light: squareWideLight,
      dark: squareWideDark,
    },
    compact: {
      center: [24.7457, 59.43585],
      zoom: 15.14,
      width: 640,
      height: 420,
      light: squareCompactLight,
      dark: squareCompactDark,
    },
  },
  last: {
    wide: {
      center: [24.73, 59.444],
      zoom: 13.6,
      width: 1040,
      height: 440,
      light: lastWideLight,
      dark: lastWideDark,
    },
    compact: {
      center: [24.738, 59.4445],
      zoom: 13.2,
      width: 400,
      height: 300,
      light: lastCompactLight,
      dark: lastCompactDark,
    },
  },
} satisfies Record<string, MapViews>;

// Web Mercator with 512 px tiles, as MapLibre draws it.
function world([lng, lat]: LngLat, zoom: number) {
  const size = 512 * 2 ** zoom;
  const angle = Math.PI / 4 + (lat * Math.PI) / 360;
  return {
    x: (size * (lng + 180)) / 360,
    y: (size * (1 - Math.log(Math.tan(angle)) / Math.PI)) / 2,
  };
}

const round = (n: number) => Math.round(n * 10) / 10;

export function project(view: MapView, position: LngLat): [number, number] {
  const point = world(position, view.zoom);
  const center = world(view.center, view.zoom);
  return [
    round(view.width / 2 + point.x - center.x),
    round(view.height / 2 + point.y - center.y),
  ];
}

export function linePath(view: MapView, line: LngLat[]): string {
  return `M${line.map((p) => project(view, p).join(" ")).join("L")}`;
}
