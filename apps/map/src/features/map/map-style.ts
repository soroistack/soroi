import type {
  ExpressionSpecification,
  LayerSpecification,
  StyleSpecification,
} from "maplibre-gl";

export type MapTheme = "light" | "dark";

type Palette = {
  background: string;
  water: string;
  waterLine: string;
  park: string;
  wood: string;
  farmland: string;
  residential: string;
  industrial: string;
  building: string;
  buildingLine: string;
  rail: string;
  boundary: string;
  roadCase: string;
  road: string;
  roadMinor: string;
  major: string;
  majorCase: string;
  motorway: string;
  motorwayCase: string;
  path: string;
  label: string;
  labelMuted: string;
  labelWater: string;
  halo: string;
  poi: string;
};

const PALETTES: Record<MapTheme, Palette> = {
  light: {
    background: "#f3f2ee",
    water: "#b7d2e6",
    waterLine: "#a3c3dc",
    park: "#d5e7cc",
    wood: "#cfe2c4",
    farmland: "#eeeedf",
    residential: "#eceae4",
    industrial: "#e8e4e6",
    building: "#e2dfd8",
    buildingLine: "#d4d0c8",
    rail: "#c3c0ba",
    boundary: "#a9a3b8",
    roadCase: "#d3d0c9",
    road: "#ffffff",
    roadMinor: "#ffffff",
    major: "#fff6dc",
    majorCase: "#e3cf9c",
    motorway: "#fbd38d",
    motorwayCase: "#dca85a",
    path: "#c8c3ba",
    label: "#383d47",
    labelMuted: "#6b707b",
    labelWater: "#4f7a9c",
    halo: "#f8f7f4",
    poi: "#7d8592",
  },
  dark: {
    background: "#14171d",
    water: "#1b2938",
    waterLine: "#22364a",
    park: "#18241d",
    wood: "#17221b",
    farmland: "#181b1d",
    residential: "#171a20",
    industrial: "#1a1b22",
    building: "#1f232b",
    buildingLine: "#272c35",
    rail: "#353a44",
    boundary: "#4b4f63",
    roadCase: "#0f1115",
    road: "#2a2f39",
    roadMinor: "#242832",
    major: "#38404e",
    majorCase: "#12151a",
    motorway: "#5b4a2d",
    motorwayCase: "#14161b",
    path: "#323743",
    label: "#cfd4dc",
    labelMuted: "#8d939e",
    labelWater: "#7ea3c4",
    halo: "#14171d",
    poi: "#8d939e",
  },
};

export const FONT_REGULAR = ["Noto Sans Regular"];
export const FONT_MEDIUM = ["Noto Sans Medium"];
const FONT_ITALIC = ["Noto Sans Italic"];

const NAME: ExpressionSpecification = [
  "coalesce",
  ["get", "name:et"],
  ["get", "name"],
];

// The zoom where the region's own tiles take over from the world tiles.
const REGION_MIN_ZOOM = 6;

// Line width that doubles with every zoom level between the stops.
function width(stops: [zoom: number, px: number][]): ExpressionSpecification {
  return [
    "interpolate",
    ["exponential", 1.6],
    ["zoom"],
    ...stops.flat(),
  ] as ExpressionSpecification;
}

const MAJOR = ["primary", "secondary", "trunk"];
const MINOR = ["tertiary", "minor", "service"];

function roadLayers(p: Palette): LayerSpecification[] {
  const road = (
    id: string,
    classes: string[],
    color: string,
    w: [number, number][],
    minzoom: number,
    extra: Partial<LayerSpecification> = {},
  ) =>
    ({
      id,
      type: "line",
      source: "osm",
      "source-layer": "transportation",
      minzoom,
      filter: [
        "all",
        ["in", ["get", "class"], ["literal", classes]],
        ["!=", ["get", "brunnel"], "tunnel"],
      ],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": color, "line-width": width(w) },
      ...extra,
    }) as LayerSpecification;

  return [
    road(
      "road-path",
      ["path", "track"],
      p.path,
      [
        [14, 0.6],
        [18, 2],
      ],
      14,
      {
        paint: {
          "line-color": p.path,
          "line-width": width([
            [14, 0.6],
            [18, 2],
          ]),
          "line-dasharray": [2, 1.5],
        },
      },
    ),
    road(
      "road-minor-case",
      MINOR,
      p.roadCase,
      [
        [13, 1],
        [18, 16],
      ],
      13,
    ),
    road(
      "road-major-case",
      MAJOR,
      p.majorCase,
      [
        [8, 0.8],
        [18, 24],
      ],
      8,
    ),
    road(
      "road-motorway-case",
      ["motorway"],
      p.motorwayCase,
      [
        [6, 1],
        [18, 26],
      ],
      6,
    ),
    road(
      "road-minor",
      MINOR,
      p.roadMinor,
      [
        [13, 0.5],
        [18, 13],
      ],
      13,
    ),
    road(
      "road-major",
      MAJOR,
      p.major,
      [
        [8, 0.5],
        [18, 20],
      ],
      8,
    ),
    road(
      "road-motorway",
      ["motorway"],
      p.motorway,
      [
        [6, 0.6],
        [18, 22],
      ],
      6,
    ),
    {
      id: "rail",
      type: "line",
      source: "osm",
      "source-layer": "transportation",
      minzoom: 11,
      filter: ["==", ["get", "class"], "rail"],
      paint: {
        "line-color": p.rail,
        "line-width": width([
          [11, 0.6],
          [18, 2.5],
        ]),
      },
    },
  ];
}

function labelLayers(p: Palette): LayerSpecification[] {
  const halo = {
    "text-halo-color": p.halo,
    "text-halo-width": 1.4,
    "text-halo-blur": 0.4,
  };
  return [
    {
      id: "water-name",
      type: "symbol",
      source: "osm",
      "source-layer": "water_name",
      layout: {
        "text-field": NAME,
        "text-font": FONT_ITALIC,
        "text-size": 12,
        "symbol-placement": "point",
      },
      paint: { "text-color": p.labelWater, ...halo },
    },
    {
      id: "road-name",
      type: "symbol",
      source: "osm",
      "source-layer": "transportation_name",
      minzoom: 13,
      layout: {
        "text-field": NAME,
        "text-font": FONT_REGULAR,
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10, 18, 14],
        "symbol-placement": "line",
        "text-rotation-alignment": "map",
      },
      paint: { "text-color": p.label, ...halo },
    },
    {
      id: "housenumber",
      type: "symbol",
      source: "osm",
      "source-layer": "housenumber",
      minzoom: 17,
      layout: {
        "text-field": ["get", "housenumber"],
        "text-font": FONT_REGULAR,
        "text-size": 10,
      },
      paint: { "text-color": p.labelMuted, ...halo },
    },
    {
      id: "poi",
      type: "symbol",
      source: "osm",
      "source-layer": "poi",
      minzoom: 15,
      filter: ["<=", ["get", "rank"], ["step", ["zoom"], 8, 16, 20, 17, 60]],
      layout: {
        "text-field": NAME,
        "text-font": FONT_REGULAR,
        "text-size": 11,
        "text-max-width": 8,
        "text-anchor": "top",
        "text-offset": [0, 0.5],
      },
      paint: { "text-color": p.poi, ...halo },
    },
    {
      id: "poi-dot",
      type: "circle",
      source: "osm",
      "source-layer": "poi",
      minzoom: 15,
      filter: ["<=", ["get", "rank"], ["step", ["zoom"], 8, 16, 20, 17, 60]],
      paint: {
        "circle-radius": 2.5,
        "circle-color": p.poi,
        "circle-stroke-color": p.halo,
        "circle-stroke-width": 1,
      },
    },
    {
      id: "place-minor",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      minzoom: 11,
      filter: [
        "in",
        ["get", "class"],
        [
          "literal",
          ["suburb", "quarter", "neighbourhood", "hamlet", "isolated_dwelling"],
        ],
      ],
      layout: {
        "text-field": NAME,
        "text-font": FONT_REGULAR,
        "text-size": 12,
        "text-max-width": 7,
      },
      paint: { "text-color": p.labelMuted, ...halo },
    },
    {
      id: "place-village",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      minzoom: 9,
      filter: ["==", ["get", "class"], "village"],
      layout: {
        "text-field": NAME,
        "text-font": FONT_REGULAR,
        "text-size": 12,
      },
      paint: { "text-color": p.label, ...halo },
    },
    {
      id: "place-town",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      filter: ["in", ["get", "class"], ["literal", ["town", "city"]]],
      layout: {
        "text-field": NAME,
        "text-font": FONT_MEDIUM,
        "text-size": [
          "interpolate",
          ["linear"],
          ["zoom"],
          6,
          ["match", ["get", "class"], "city", 13, 11],
          12,
          ["match", ["get", "class"], "city", 18, 15],
        ],
      },
      paint: { "text-color": p.label, ...halo },
    },
  ];
}

// Source layers the world tiles have. Region-only layers (buildings, POIs) are not copied.
const WORLD_SOURCE_LAYERS = new Set([
  "earth",
  "landuse",
  "water",
  "waterway",
  "boundary",
  "transportation",
  "place",
]);

/**
 * The world copy of a layer: reads the world tiles, and shows from each feature's own
 * first zoom instead of the layer's, since Natural Earth sets that per feature.
 */
function worldLayer(layer: LayerSpecification): LayerSpecification | null {
  if (!("source-layer" in layer)) return null;
  if (!WORLD_SOURCE_LAYERS.has(layer["source-layer"] ?? "")) return null;
  const { minzoom: _minzoom, ...rest } = layer;
  return { ...rest, id: `world-${layer.id}`, source: "world" } as LayerSpecification;
}

/** Everything drawn from tiles, bottom first. */
function dataLayers(p: Palette): LayerSpecification[] {
  return [
    {
      id: "earth",
      type: "fill",
      source: "osm",
      "source-layer": "earth",
      paint: { "fill-color": p.background },
    },
    {
      id: "landuse-residential",
      type: "fill",
      source: "osm",
      "source-layer": "landuse",
      filter: [
        "in",
        ["get", "class"],
        ["literal", ["residential", "suburb", "neighbourhood"]],
      ],
      paint: { "fill-color": p.residential },
    },
    {
      id: "landuse-industrial",
      type: "fill",
      source: "osm",
      "source-layer": "landuse",
      filter: [
        "in",
        ["get", "class"],
        ["literal", ["industrial", "commercial", "retail"]],
      ],
      paint: { "fill-color": p.industrial },
    },
    {
      id: "landcover-farmland",
      type: "fill",
      source: "osm",
      "source-layer": "landcover",
      filter: ["==", ["get", "class"], "farmland"],
      paint: { "fill-color": p.farmland },
    },
    {
      id: "landcover-wood",
      type: "fill",
      source: "osm",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["wood", "forest"]]],
      paint: { "fill-color": p.wood },
    },
    {
      id: "park",
      type: "fill",
      source: "osm",
      "source-layer": "park",
      paint: { "fill-color": p.park },
    },
    {
      id: "landcover-grass",
      type: "fill",
      source: "osm",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["grass", "wetland"]]],
      paint: { "fill-color": p.park, "fill-opacity": 0.6 },
    },
    {
      id: "water",
      type: "fill",
      source: "osm",
      "source-layer": "water",
      paint: { "fill-color": p.water },
    },
    {
      id: "waterway",
      type: "line",
      source: "osm",
      "source-layer": "waterway",
      minzoom: 10,
      paint: {
        "line-color": p.waterLine,
        "line-width": width([
          [3, 0.4],
          [10, 0.6],
          [18, 4],
        ]),
      },
    },
    {
      id: "building",
      type: "fill",
      source: "osm",
      "source-layer": "building",
      minzoom: 14,
      paint: {
        "fill-color": p.building,
        "fill-outline-color": p.buildingLine,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0, 15, 1],
      },
    },
    {
      id: "boundary-state",
      type: "line",
      source: "osm",
      "source-layer": "boundary",
      minzoom: 4,
      filter: ["==", ["get", "admin_level"], 4],
      paint: {
        "line-color": p.boundary,
        "line-width": 0.6,
        "line-opacity": 0.6,
        "line-dasharray": [2, 2],
      },
    },
    {
      id: "boundary-country",
      type: "line",
      source: "osm",
      "source-layer": "boundary",
      filter: [
        "all",
        ["==", ["get", "admin_level"], 2],
        ["!=", ["get", "maritime"], 1],
      ],
      paint: {
        "line-color": p.boundary,
        "line-width": 1.2,
        "line-dasharray": [3, 2],
      },
    },
    ...roadLayers(p),
    ...labelLayers(p),
    {
      id: "place-country",
      type: "symbol",
      source: "osm",
      "source-layer": "place",
      maxzoom: 8,
      filter: ["==", ["get", "class"], "country"],
      layout: {
        "text-field": NAME,
        "text-font": FONT_MEDIUM,
        "text-size": ["interpolate", ["linear"], ["zoom"], 2, 11, 6, 15],
        "text-max-width": 8,
        "text-letter-spacing": 0.08,
      },
      paint: {
        "text-color": p.labelMuted,
        "text-halo-color": p.halo,
        "text-halo-width": 1.4,
      },
    },
  ];
}

/**
 * The map style. The tiles, fonts and every other file come from this app's own server.
 * The world tiles draw first. From zoom 6 the region tiles cover their outline with sea
 * colour and draw their own detail on top, so the two never show at once.
 */
export function mapStyle(origin: string, theme: MapTheme): StyleSpecification {
  const p = PALETTES[theme];
  const region = dataLayers(p);
  const world = region.flatMap((layer) => worldLayer(layer) ?? []);
  return {
    version: 8,
    name: `Soroi ${theme}`,
    glyphs: `${origin}/fonts/{fontstack}/{range}.pbf`,
    sources: {
      world: {
        type: "vector",
        tiles: [`${origin}/world-tiles/{z}/{x}/{y}.mvt`],
        minzoom: 0,
        maxzoom: 8,
        attribution: "Natural Earth",
      },
      osm: {
        type: "vector",
        tiles: [`${origin}/tiles/{z}/{x}/{y}.mvt`],
        minzoom: REGION_MIN_ZOOM,
        maxzoom: 14,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": p.water },
      },
      ...world,
      {
        id: "region-cover",
        type: "fill",
        source: "osm",
        "source-layer": "coverage",
        paint: { "fill-color": p.water },
      },
      ...region,
    ],
  };
}
