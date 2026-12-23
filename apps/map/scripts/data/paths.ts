import { resolve } from "node:path";

// Every downloaded and built file of the map lives here. Never in git.
export const DATA_DIR = resolve(process.env.MAP_DATA_DIR ?? "data");
export const REGION = process.env.MAP_REGION ?? "europe/estonia";
export const REGION_NAME = REGION.split("/").at(-1)!;

export const files = {
  osm: resolve(DATA_DIR, `${REGION_NAME}-latest.osm.pbf`),
  graph: resolve(DATA_DIR, `${REGION_NAME}.graph`),
  places: resolve(DATA_DIR, "places.jsonl.gz"),
  parking: resolve(DATA_DIR, "parking.jsonl.gz"),
  fonts: resolve(DATA_DIR, "fonts"),
};
