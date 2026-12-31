import type { LngLat, NavRoute } from "@soroi/map-nav";
import type {
  Feature as GeoFeature,
  FeatureCollection,
  Geometry,
} from "geojson";
import type {
  GeoJSONSource,
  Map as MapLibreMap,
  PaddingOptions,
} from "maplibre-gl";
import type { MapTheme } from "~/features/map/map-style";
import type { Bus } from "~/features/traffic/bus";
import type { FlowSegment } from "~/features/traffic/road-event";
import type { TransitTrip } from "~/features/transit/trip";
import { distance } from "@soroi/map-nav";
import { FIRST_LABEL_LAYER, FONT_MEDIUM } from "~/features/map/map-style";
import { VEHICLES } from "~/features/transit/vehicles";

// Our own layers on top of the base map: slow roads, routes, the walk from a parking lot,
// buses, markers and the position puck. Plain functions on a MapLibre map, shared by the web page and the phone embed.

type Feature = GeoFeature<Geometry, Record<string, unknown>>;

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

export const COLORS = {
  route: "#2f7bf6",
  routeCase: "#1a56c4",
  alternative: "#9bb8e8",
  alternativeCase: "#6f8fc4",
  parking: "#3a6fd8",
  start: "#ffffff",
  slow: "#f0962e",
  jam: "#d6322f",
};

const PIN_SCALE = 2;

/**
 * A map pin for the picked place and the destination, drawn on a canvas once per style.
 * The tip of the pin is at the bottom centre of the image.
 */
function pinImage(): ImageData {
  const w = 30 * PIN_SCALE;
  const h = 40 * PIN_SCALE;
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.canvas.width = w;
  ctx.canvas.height = h;
  ctx.scale(PIN_SCALE, PIN_SCALE);
  ctx.shadowColor = "rgba(0, 0, 0, 0.3)";
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  ctx.beginPath();
  ctx.moveTo(15, 38);
  ctx.bezierCurveTo(15, 38, 3, 24, 3, 14.5);
  ctx.arc(15, 14.5, 12, Math.PI, 0);
  ctx.bezierCurveTo(27, 24, 15, 38, 15, 38);
  ctx.closePath();
  ctx.fillStyle = COLORS.route;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(15, 14.5, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  return ctx.getImageData(0, 0, w, h);
}

function busImage(color: string, halo: string): ImageData {
  const size = 30 * PIN_SCALE;
  const ctx = document.createElement("canvas").getContext("2d")!;
  ctx.canvas.width = size;
  ctx.canvas.height = size;
  ctx.scale(PIN_SCALE, PIN_SCALE);
  ctx.beginPath();
  ctx.moveTo(15, 1.5);
  ctx.lineTo(21, 7.5);
  ctx.arc(15, 15, 9.5, -0.9, Math.PI + 0.9);
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = halo;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  return ctx.getImageData(0, 0, size, size);
}

function collection(features: Feature[]): FeatureCollection {
  return { type: "FeatureCollection", features };
}

function setData(map: MapLibreMap, id: string, data: FeatureCollection) {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
}

/** Adds the sources and layers once, after the style has loaded or changed. */
export function addOverlays(map: MapLibreMap, theme: MapTheme) {
  if (map.getSource("routes")) return;
  const halo = theme === "dark" ? "#14171d" : "#ffffff";
  for (const id of [
    "flow",
    "routes",
    "walk",
    "trip",
    "buses",
    "markers",
    "puck",
  ]) {
    map.addSource(id, { type: "geojson", data: EMPTY });
  }

  map.addLayer(
    {
      id: "flow",
      type: "line",
      source: "flow",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "match",
          ["get", "level"],
          "jam",
          COLORS.jam,
          COLORS.slow,
        ],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 16, 5],
        "line-offset": ["interpolate", ["linear"], ["zoom"], 10, 1, 16, 4],
      },
    },
    FIRST_LABEL_LAYER,
  );

  map.addLayer({
    id: "route-alt-case",
    type: "line",
    source: "routes",
    filter: ["!", ["get", "selected"]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.alternativeCase,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 3, 16, 7],
    },
  });
  map.addLayer({
    id: "route-alt",
    type: "line",
    source: "routes",
    filter: ["!", ["get", "selected"]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.alternative,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 1.5, 16, 4.5],
    },
  });
  map.addLayer({
    id: "route-case",
    type: "line",
    source: "routes",
    filter: ["get", "selected"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.routeCase,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 4, 16, 8.5],
    },
  });
  map.addLayer({
    id: "route",
    type: "line",
    source: "routes",
    filter: ["get", "selected"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.route,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2.5, 16, 5.5],
    },
  });

  map.addLayer({
    id: "walk",
    type: "line",
    source: "walk",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.route,
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 2, 16, 4],
      "line-dasharray": [0.5, 2],
    },
  });

  map.addLayer({
    id: "trip-ride-case",
    type: "line",
    source: "trip",
    filter: ["==", ["get", "kind"], "ride"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": halo,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 4.5, 16, 9],
    },
  });
  map.addLayer({
    id: "trip-ride",
    type: "line",
    source: "trip",
    filter: ["==", ["get", "kind"], "ride"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 2.5, 16, 5.5],
    },
  });
  map.addLayer({
    id: "trip-walk",
    type: "line",
    source: "trip",
    filter: ["==", ["get", "kind"], "walk"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.route,
      "line-width": ["interpolate", ["linear"], ["zoom"], 12, 2, 16, 4],
      "line-dasharray": [0.5, 2],
    },
  });
  map.addLayer({
    id: "trip-stops",
    type: "circle",
    source: "trip",
    filter: ["==", ["get", "kind"], "stop"],
    paint: {
      "circle-radius": 4.5,
      "circle-color": "#ffffff",
      "circle-stroke-color": ["get", "color"],
      "circle-stroke-width": 2.5,
    },
  });

  for (const kind of ["bus", "tram"] as const) {
    if (!map.hasImage(kind))
      map.addImage(kind, busImage(VEHICLES[kind].color, halo), {
        pixelRatio: PIN_SCALE,
      });
  }
  map.addLayer(
    {
      id: "buses",
      type: "symbol",
      source: "buses",
      layout: {
        "icon-image": ["get", "kind"],
        "icon-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          10,
          0.2,
          14,
          0.42,
          16,
          0.8,
        ],
        "icon-rotate": ["get", "headingDegrees"],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "text-field": ["get", "line"],
        "text-font": FONT_MEDIUM,
        "text-size": 9,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
      },
      paint: {
        "icon-opacity": [
          "interpolate",
          ["linear"],
          ["zoom"],
          13,
          0.55,
          16,
          0.8,
        ],
        "text-color": "#ffffff",
        "text-opacity": ["step", ["zoom"], 0, 15.5, 1],
      },
    },
    FIRST_LABEL_LAYER,
  );

  map.addLayer({
    id: "markers",
    type: "circle",
    source: "markers",
    filter: ["match", ["get", "role"], ["from", "via"], true, false],
    paint: {
      "circle-radius": ["match", ["get", "role"], "from", 6, 5],
      "circle-color": [
        "match",
        ["get", "role"],
        "from",
        COLORS.start,
        COLORS.route,
      ],
      "circle-stroke-color": [
        "match",
        ["get", "role"],
        "from",
        COLORS.route,
        halo,
      ],
      "circle-stroke-width": 2.5,
    },
  });

  map.addLayer({
    id: "parking",
    type: "circle",
    source: "markers",
    filter: ["==", ["get", "role"], "parking"],
    paint: {
      "circle-radius": ["case", ["get", "selected"], 11, 8],
      "circle-color": COLORS.parking,
      "circle-opacity": ["case", ["get", "selected"], 1, 0.75],
      "circle-stroke-color": halo,
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "parking-label",
    type: "symbol",
    source: "markers",
    filter: ["==", ["get", "role"], "parking"],
    layout: {
      "text-field": "P",
      "text-font": FONT_MEDIUM,
      "text-size": ["case", ["get", "selected"], 13, 10],
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": "#ffffff" },
  });

  if (!map.hasImage("pin"))
    map.addImage("pin", pinImage(), { pixelRatio: PIN_SCALE });
  map.addLayer({
    id: "pins",
    type: "symbol",
    source: "markers",
    filter: ["match", ["get", "role"], ["place", "to"], true, false],
    layout: {
      "icon-image": "pin",
      "icon-anchor": "bottom",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });

  map.addLayer({
    id: "puck-halo",
    type: "circle",
    source: "puck",
    paint: {
      "circle-radius": 18,
      "circle-color": COLORS.route,
      "circle-opacity": 0.16,
    },
  });
  map.addLayer({
    id: "puck",
    type: "circle",
    source: "puck",
    paint: {
      "circle-radius": 8,
      "circle-color": COLORS.route,
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 3,
    },
  });
}

export function setRoutes(
  map: MapLibreMap,
  routes: NavRoute[],
  selected: number,
) {
  // The selected route is drawn last, on top of the others.
  const order = routes
    .map((route, index) => ({ route, index }))
    .sort((a, b) => (a.index === selected ? 1 : b.index === selected ? -1 : 0));
  setData(
    map,
    "routes",
    collection(
      order.map(({ route, index }) => ({
        type: "Feature",
        properties: { index, selected: index === selected },
        geometry: { type: "LineString", coordinates: route.coordinates },
      })),
    ),
  );
}

/** The walk from a parking lot to the destination, or nothing. */
export function setWalk(map: MapLibreMap, line: LngLat[] | null) {
  setData(
    map,
    "walk",
    collection(
      line
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: line },
            },
          ]
        : [],
    ),
  );
}

export function setTrip(map: MapLibreMap, trip: TransitTrip | null) {
  setData(
    map,
    "trip",
    collection(
      (trip?.legs ?? []).flatMap((leg): Feature[] => {
        const color = leg.kind === "ride" ? VEHICLES[leg.vehicle].color : "";
        const line: Feature = {
          type: "Feature",
          properties: { kind: leg.kind, color },
          geometry: { type: "LineString", coordinates: leg.line },
        };
        if (leg.kind === "walk") return [line];
        return [
          line,
          ...[leg.line[0]!, leg.line.at(-1)!].map((coordinates): Feature => ({
            type: "Feature",
            properties: { kind: "stop", color },
            geometry: { type: "Point", coordinates },
          })),
        ];
      }),
    ),
  );
}

export function setFlow(
  map: MapLibreMap,
  flow: Pick<FlowSegment, "line" | "level">[],
) {
  setData(
    map,
    "flow",
    collection(
      flow.map(({ line, level }) => ({
        type: "Feature",
        properties: { level },
        geometry: { type: "LineString", coordinates: line },
      })),
    ),
  );
}

function setBuses(map: MapLibreMap, buses: Bus[]) {
  setData(
    map,
    "buses",
    collection(
      buses.map(({ kind, line, headingDegrees, position }) => ({
        type: "Feature",
        properties: { kind, line, headingDegrees },
        geometry: { type: "Point", coordinates: position },
      })),
    ),
  );
}

const GLIDE_MS = 10_000;
const GLIDE_STEP_MS = 250;
const GLIDE_STEP_CLOSE_UP_MS = 80;
const CLOSE_UP_ZOOM = 15;
const GLIDE_FROM_ZOOM = 12;
const GLIDE_AT_MOST_METRES = 500;

export function glideBuses(
  map: MapLibreMap,
  drawnAt: Map<string, LngLat>,
  buses: Bus[],
): () => void {
  const from = new Map(drawnAt);
  drawnAt.clear();
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = performance.now();
  const draw = (share: number) => {
    const moved = buses.map((bus) => {
      const a = from.get(bus.id);
      const b = bus.position;
      const position: LngLat =
        !a || still || distance(a, b) > GLIDE_AT_MOST_METRES
          ? b
          : [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
      drawnAt.set(bus.id, position);
      return { ...bus, position };
    });
    setBuses(map, moved);
  };
  draw(0);
  if (still || !buses.some((bus) => from.has(bus.id))) return () => undefined;
  let timer = 0;
  const step = () => {
    const share = Math.min(1, (performance.now() - start) / GLIDE_MS);
    const zoom = map.getZoom();
    if (share === 1 || zoom >= GLIDE_FROM_ZOOM) draw(share);
    if (share < 1)
      timer = window.setTimeout(
        step,
        zoom < CLOSE_UP_ZOOM ? GLIDE_STEP_MS : GLIDE_STEP_CLOSE_UP_MS,
      );
  };
  step();
  return () => window.clearTimeout(timer);
}

export type MarkerRole = "from" | "to" | "via" | "place" | "parking";

export type MapMarker = {
  role: MarkerRole;
  position: LngLat;
  // A parking lot the route goes to.
  selected?: boolean;
};

export function setMarkers(map: MapLibreMap, markers: MapMarker[]) {
  setData(
    map,
    "markers",
    collection(
      markers.map((marker) => ({
        type: "Feature",
        properties: { role: marker.role, selected: marker.selected ?? false },
        geometry: { type: "Point", coordinates: marker.position },
      })),
    ),
  );
}

export function setPuck(map: MapLibreMap, position: LngLat | null) {
  setData(
    map,
    "puck",
    collection(
      position
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "Point", coordinates: position },
            },
          ]
        : [],
    ),
  );
}

export function fitLine(
  map: MapLibreMap,
  line: LngLat[],
  padding: PaddingOptions | number,
) {
  if (!line.length) return;
  let [minLng, minLat] = line[0]!;
  let [maxLng, maxLat] = line[0]!;
  for (const [lng, lat] of line) {
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  map.fitBounds(
    [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    { padding, maxZoom: 16, duration: 600 },
  );
}
