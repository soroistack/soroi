import type { EmbedPerson, LngLat, NavRoute } from "@soroi/map-nav";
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
  start: "#ffffff",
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
  for (const id of ["routes", "walk", "markers", "puck", "people"]) {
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

  // People in Soroi Find: an accuracy halo in metres, a dot in their colour and their initials.
  map.addLayer({
    id: "people-accuracy",
    type: "circle",
    source: "people",
    paint: {
      "circle-radius": [
        "interpolate",
        ["exponential", 2],
        ["zoom"],
        0,
        ["/", ["get", "r22"], 2 ** 22],
        22,
        ["get", "r22"],
      ],
      "circle-color": ["get", "color"],
      "circle-opacity": 0.12,
    },
  });
  map.addLayer({
    id: "people",
    type: "circle",
    source: "people",
    paint: {
      "circle-radius": 15,
      "circle-color": ["get", "color"],
      "circle-opacity": ["case", ["get", "stale"], 0.5, 1],
      "circle-stroke-color": halo,
      "circle-stroke-width": 2.5,
    },
  });
  map.addLayer({
    id: "people-label",
    type: "symbol",
    source: "people",
    layout: {
      "text-field": ["get", "initials"],
      "text-font": FONT_MEDIUM,
      "text-size": 12,
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": "#ffffff" },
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

// Metres per pixel at zoom 22 on the equator. The accuracy halo scales from it with the zoom.
const METRES_PER_PX_Z22 = 40_075_016.686 / 256 / 2 ** 22;

export function setPeople(map: MapLibreMap, people: EmbedPerson[]) {
  setData(
    map,
    "people",
    collection(
      people.map((person) => ({
        type: "Feature",
        properties: {
          id: person.id,
          initials: person.initials,
          color: person.color,
          stale: person.stale,
          r22:
            (person.accuracy ?? 0) /
            (METRES_PER_PX_Z22 *
              Math.cos((person.position[1] * Math.PI) / 180)),
        },
        geometry: { type: "Point", coordinates: person.position },
      })),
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
