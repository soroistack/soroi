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
import { FONT_MEDIUM } from "~/features/map/map-style";

// Our own layers on top of the base map: routes, the walk from a parking lot, markers and
// the position puck. Plain functions on a MapLibre map, shared by the web page and the phone embed.

type Feature = GeoFeature<Geometry, Record<string, unknown>>;

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

export const COLORS = {
  route: "#2f7bf6",
  routeCase: "#1a56c4",
  alternative: "#9bb8e8",
  alternativeCase: "#6f8fc4",
  parking: "#3a6fd8",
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
  for (const id of ["routes", "walk", "markers", "puck"]) {
    map.addSource(id, { type: "geojson", data: EMPTY });
  }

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
    id: "markers",
    type: "circle",
    source: "markers",
    filter: ["!=", ["get", "role"], "parking"],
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
