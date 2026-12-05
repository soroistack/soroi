import { resolve } from "node:path";

// Every downloaded and built file of the map lives here. Never in git.
export const DATA_DIR = resolve(process.env.MAP_DATA_DIR ?? "data");
export const REGION = process.env.MAP_REGION ?? "europe/estonia";
export const REGION_NAME = REGION.split("/").at(-1)!;

export const files = {
  osm: resolve(DATA_DIR, `${REGION_NAME}-latest.osm.pbf`),
  tiles: resolve(DATA_DIR, `${REGION_NAME}.pmtiles`),
  graph: resolve(DATA_DIR, `${REGION_NAME}.graph`),
  poly: resolve(DATA_DIR, `${REGION_NAME}.poly`),
  world: resolve(DATA_DIR, "world"),
  worldTiles: resolve(DATA_DIR, "world.pmtiles"),
  fonts: resolve(DATA_DIR, "fonts"),
};

// Natural Earth files the world tiles are made of. builder/src/world.rs reads each one.
export const WORLD_LAYERS = [
  "ne_10m_land",
  "ne_10m_lakes",
  "ne_10m_rivers_lake_centerlines",
  "ne_10m_admin_0_boundary_lines_land",
  "ne_10m_admin_1_states_provinces_lines",
  "ne_10m_roads",
  "ne_10m_populated_places_simple",
  "ne_10m_admin_0_countries",
  "ne_10m_urban_areas",
];
