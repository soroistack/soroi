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
import type { FlowSegment, RoadEvent } from "~/features/traffic/road-event";
import { FONT_MEDIUM } from "~/features/map/map-style";

// Our own layers on top of the base map: traffic, road events, routes, markers and the
// position puck. Plain functions on a MapLibre map, shared by the web page and the phone embed.

type Feature = GeoFeature<Geometry, Record<string, unknown>>;

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

export const COLORS = {
  route: "#2f7bf6",
  routeCase: "#1a56c4",
  alternative: "#9bb8e8",
  alternativeCase: "#6f8fc4",
  slow: "#f2a33a",
  jam: "#e5484d",
  closed: "#b4232a",
  limited: "#d98a1c",
  roadworks: "#d98a1c",
  camera: "#5b5f6b",
  place: "#e5484d",
  start: "#ffffff",
};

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
  for (const id of ["traffic", "events", "routes", "markers", "puck"]) {
    map.addSource(id, { type: "geojson", data: EMPTY });
  }
  const beforeLabels = map.getLayer("road-name") ? "road-name" : undefined;

  map.addLayer(
    {
      id: "traffic",
      type: "line",
      source: "traffic",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "match",
          ["get", "level"],
          "jam",
          COLORS.jam,
          "closed",
          COLORS.closed,
          "limited",
          COLORS.limited,
          COLORS.slow,
        ],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 16, 6],
        "line-dasharray": [
          "match",
          ["get", "level"],
          "closed",
          ["literal", [1, 1]],
          ["literal", [1, 0]],
        ],
      },
    },
    beforeLabels,
  );

  map.addLayer({
    id: "route-alt-case",
    type: "line",
    source: "routes",
    filter: ["!", ["get", "selected"]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": COLORS.alternativeCase,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5, 16, 12],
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
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 3, 16, 8],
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
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 7, 16, 14],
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
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 4.5, 16, 10],
    },
  });

  map.addLayer({
    id: "events",
    type: "circle",
    source: "events",
    minzoom: 8,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 8, 4, 15, 8],
      "circle-color": [
        "match",
        ["get", "kind"],
        "closure",
        COLORS.closed,
        "camera",
        COLORS.camera,
        COLORS.roadworks,
      ],
      "circle-stroke-color": halo,
      "circle-stroke-width": 2,
    },
  });
  map.addLayer({
    id: "events-label",
    type: "symbol",
    source: "events",
    minzoom: 13,
    filter: ["==", ["get", "kind"], "camera"],
    layout: {
      "text-field": ["to-string", ["get", "kmh"]],
      "text-font": FONT_MEDIUM,
      "text-size": 9,
      "text-allow-overlap": true,
    },
    paint: { "text-color": "#ffffff" },
  });

  map.addLayer({
    id: "markers",
    type: "circle",
    source: "markers",
    paint: {
      "circle-radius": ["match", ["get", "role"], "place", 9, 7],
      "circle-color": [
        "match",
        ["get", "role"],
        "from",
        COLORS.start,
        "place",
        COLORS.place,
        COLORS.route,
      ],
      "circle-stroke-color": [
        "match",
        ["get", "role"],
        "from",
        COLORS.route,
        halo,
      ],
      "circle-stroke-width": 3,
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

export function setTraffic(
  map: MapLibreMap,
  flow: FlowSegment[],
  events: RoadEvent[],
) {
  const eventLines: Feature[] = events.flatMap((event) =>
    event.line &&
    (event.kind === "closure" ||
      event.kind === "speed-limited" ||
      event.kind === "one-way-closed")
      ? [
          {
            type: "Feature",
            properties: {
              level: event.kind === "closure" ? "closed" : "limited",
            },
            geometry: { type: "LineString", coordinates: event.line },
          },
        ]
      : [],
  );
  setData(
    map,
    "traffic",
    collection([
      ...flow.map((segment): Feature => ({
        type: "Feature",
        properties: { level: segment.level },
        geometry: { type: "LineString", coordinates: segment.line },
      })),
      ...eventLines,
    ]),
  );
  setData(
    map,
    "events",
    collection(
      events.map((event) => ({
        type: "Feature",
        id: event.id,
        properties: { id: event.id, kind: event.kind, kmh: event.kmh ?? "" },
        geometry: { type: "Point", coordinates: event.position },
      })),
    ),
  );
}

export type MarkerRole = "from" | "to" | "via" | "place";

export function setMarkers(
  map: MapLibreMap,
  markers: { role: MarkerRole; position: LngLat }[],
) {
  setData(
    map,
    "markers",
    collection(
      markers.map((marker) => ({
        type: "Feature",
        properties: { role: marker.role },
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
