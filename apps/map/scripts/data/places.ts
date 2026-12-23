import { createWriteStream, renameSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { createOSMStream } from "osm-pbf-parser-node";

import { normalizeSearch } from "../../src/features/places/normalize";
import { loadPlaces } from "./load-places";
import { files } from "./paths";

// Builds map.place from the OSM extract in two passes. Ways come after nodes in a PBF file,
// so pass 1 reads the ways and notes which nodes they need; pass 2 reads the nodes.

type Tags = Record<string, string>;
type Row = {
  id: string;
  name: string;
  kind: string;
  address: string;
  area: string;
  lng: number;
  lat: number;
  rank: number;
};

const POI_KEYS = [
  "amenity",
  "shop",
  "tourism",
  "leisure",
  "office",
  "craft",
  "healthcare",
  "historic",
  "aeroway",
  "railway",
  "public_transport",
  "sport",
] as const;
const SETTLEMENT_RANKS: Record<string, number> = {
  city: 30,
  town: 25,
  village: 15,
  suburb: 14,
  quarter: 12,
  neighbourhood: 10,
  hamlet: 8,
  island: 12,
  isolated_dwelling: 4,
};
const STREET_TYPES = new Set([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "pedestrian",
  "service",
]);
const BIG_POIS = new Set([
  "mall",
  "station",
  "aerodrome",
  "hospital",
  "university",
  "stadium",
  "ferry_terminal",
]);
// Way nodes kept per way for the centre point. A few spread-out nodes are enough for a label.
const REFS_PER_WAY = 6;

// Bus stops have one row per platform and stop position, so they rank low.
const LOW_POIS = new Set([
  "platform",
  "stop_position",
  "parcel_locker",
  "bench",
  "shelter",
  "information",
]);

function rankOf(kind: string) {
  if (BIG_POIS.has(kind)) return 14;
  return LOW_POIS.has(kind) ? 4 : 10;
}

type Parking = {
  id: string;
  name: string;
  kind: string;
  fee: string;
  capacity: number | null;
  access: string;
  lng: number;
  lat: number;
};

// Lots the public cannot use. Garage boxes and carports belong to someone.
const CLOSED_ACCESS = new Set([
  "private",
  "no",
  "residents",
  "permit",
  "delivery",
]);
const CLOSED_KINDS = new Set(["garage_boxes", "carports", "garage"]);

function describeParking(
  id: string,
  tags: Tags,
): Omit<Parking, "lng" | "lat"> | null {
  if (tags.amenity !== "parking") return null;
  const access = tags.access ?? "";
  if (CLOSED_ACCESS.has(access) || CLOSED_KINDS.has(tags.parking ?? ""))
    return null;
  const capacity = Number.parseInt(tags.capacity ?? "", 10);
  const fee = tags.fee === "no" ? "no" : tags.fee ? "yes" : "";
  return {
    id,
    name: tags["name:et"] ?? tags.name ?? "",
    kind: tags.parking ?? "",
    fee,
    capacity: Number.isFinite(capacity) && capacity > 0 ? capacity : null,
    access: access === "customers" ? "customers" : "",
  };
}

// Railway lines and tracks are not places. Only stops are.
const RAILWAY_PLACES = new Set(["station", "halt", "tram_stop"]);

function poiKind(tags: Tags): string | null {
  for (const key of POI_KEYS) {
    const value = tags[key];
    if (key === "railway" && value && !RAILWAY_PLACES.has(value)) continue;
    if (value && value !== "yes" && value !== "no") return value;
  }
  if (tags.building && tags.name) return "building";
  return null;
}

function streetAddress(tags: Tags): string {
  const street = tags["addr:street"] ?? tags["addr:place"] ?? "";
  const number = tags["addr:housenumber"] ?? "";
  const unit = tags["addr:unit"] ? `-${tags["addr:unit"]}` : "";
  return [street, `${number}${unit}`].filter(Boolean).join(" ");
}

function describe(
  id: string,
  tags: Tags,
): Omit<Row, "lng" | "lat" | "area"> | null {
  const name = tags["name:et"] ?? tags.name;
  const address = streetAddress(tags);
  const settlement = tags.place && SETTLEMENT_RANKS[tags.place];
  if (name && settlement)
    return { id, name, kind: tags.place!, address: "", rank: settlement };
  const kind = poiKind(tags);
  if (name && kind) return { id, name, kind, address, rank: rankOf(kind) };
  if (
    name &&
    tags.highway &&
    STREET_TYPES.has(tags.highway) &&
    id.startsWith("w")
  )
    return { id, name, kind: "street", address: "", rank: 8 };
  if (tags["addr:housenumber"] && address)
    return { id, name: address, kind: "address", address, rank: 5 };
  return null;
}

function sampleRefs(refs: number[]) {
  if (refs.length <= REFS_PER_WAY) return refs;
  const step = (refs.length - 1) / (REFS_PER_WAY - 1);
  return Array.from(
    { length: REFS_PER_WAY },
    (_, i) => refs[Math.round(i * step)]!,
  );
}

type Entity =
  | { type: "node"; id: number; lat: number; lon: number; tags?: Tags }
  | { type: "way"; id: number; refs: number[]; tags?: Tags }
  | { type: "relation"; id: number; tags?: Tags };

async function* entities() {
  for await (const item of createOSMStream(files.osm)) yield item as Entity;
}

console.info("Pass 1: ways");
const pendingWays: {
  place: Omit<Row, "lng" | "lat" | "area">;
  refs: number[];
  street?: string;
}[] = [];
const neededNodes = new Set<number>();
const pendingParking: { lot: Omit<Parking, "lng" | "lat">; refs: number[] }[] =
  [];
for await (const item of entities()) {
  if (item.type !== "way" || !item.tags) continue;
  const lot = describeParking(`w${item.id}`, item.tags);
  if (lot) {
    const refs = sampleRefs(item.refs);
    for (const ref of refs) neededNodes.add(ref);
    pendingParking.push({ lot, refs });
  }
  const place = describe(`w${item.id}`, item.tags);
  if (!place) continue;
  const refs =
    place.kind === "street"
      ? [item.refs[Math.floor(item.refs.length / 2)]!]
      : sampleRefs(item.refs);
  for (const ref of refs) neededNodes.add(ref);
  pendingWays.push({ place, refs });
}
console.info(
  `  ${pendingWays.length} ways, ${neededNodes.size} nodes to look up`,
);

console.info("Pass 2: nodes");
const coords = new Map<number, [number, number]>();
const found: Row[] = [];
const lots: Parking[] = [];
for await (const item of entities()) {
  if (item.type !== "node") continue;
  if (neededNodes.has(item.id)) coords.set(item.id, [item.lon, item.lat]);
  if (!item.tags) continue;
  const lot = describeParking(`n${item.id}`, item.tags);
  if (lot) lots.push({ ...lot, lng: item.lon, lat: item.lat });
  const place = describe(`n${item.id}`, item.tags);
  if (place) found.push({ ...place, lng: item.lon, lat: item.lat, area: "" });
}

// Streets are split into many ways. One row per street name and 2 km cell is enough.
const streetCells = new Set<string>();
for (const way of pendingWays) {
  const points = way.refs.flatMap((ref) =>
    coords.has(ref) ? [coords.get(ref)!] : [],
  );
  if (!points.length) continue;
  const lng = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const lat = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  if (way.place.kind === "street") {
    const cell = `${way.place.name}|${Math.round(lng / 0.03)}|${Math.round(lat / 0.018)}`;
    if (streetCells.has(cell)) continue;
    streetCells.add(cell);
  }
  found.push({ ...way.place, lng, lat, area: "" });
}

for (const { lot, refs } of pendingParking) {
  const points = refs.flatMap((ref) =>
    coords.has(ref) ? [coords.get(ref)!] : [],
  );
  if (!points.length) continue;
  const lng = points.reduce((sum, p) => sum + p[0], 0) / points.length;
  const lat = points.reduce((sum, p) => sum + p[1], 0) / points.length;
  lots.push({ ...lot, lng, lat });
}

// An address is often both a node and a building outline. Keep one per address and block.
const seenAddresses = new Set<string>();
const rows = found.filter((row) => {
  if (row.kind !== "address") return true;
  const key = `${row.address}|${Math.round(row.lng / 0.002)}|${Math.round(row.lat / 0.001)}`;
  if (seenAddresses.has(key)) return false;
  seenAddresses.add(key);
  return true;
});

// Each place gets the nearest settlement as its area, looked up in a 0.1-degree grid.
const settlements = rows.filter(
  (row) => SETTLEMENT_RANKS[row.kind] && row.rank >= 8,
);
const grid = new Map<string, Row[]>();
const cellOf = (lng: number, lat: number) =>
  `${Math.floor(lng / 0.1)}|${Math.floor(lat / 0.1)}`;
for (const s of settlements) {
  const key = cellOf(s.lng, s.lat);
  grid.set(key, [...(grid.get(key) ?? []), s]);
}
function nearestSettlement(row: Row) {
  let best: Row | null = null;
  let bestScore = Infinity;
  const cx = Math.floor(row.lng / 0.1);
  const cy = Math.floor(row.lat / 0.1);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      for (const s of grid.get(`${cx + dx}|${cy + dy}`) ?? []) {
        if (s === row) continue;
        const d = Math.hypot((s.lng - row.lng) * 0.52, s.lat - row.lat) * 111;
        // Big towns reach further: a point 5 km from Tallinn's centre is still in Tallinn.
        const score = d / (s.rank >= 25 ? 4 : s.rank >= 14 ? 1.5 : 1);
        if (d < 12 && score < bestScore) {
          best = s;
          bestScore = score;
        }
      }
    }
  }
  return best?.name ?? "";
}
for (const row of rows) {
  if (!SETTLEMENT_RANKS[row.kind]) row.area = nearestSettlement(row);
}

// Writes JSON lines, one array per row, gzipped. The image ships these files and its release
// command loads them (load-places.ts). Without --files-only the database loads them now too.
async function writeLines(path: string, rows: unknown[][]) {
  const gzip = createGzip();
  const done = pipeline(gzip, createWriteStream(`${path}.part`));
  for (const row of rows)
    if (!gzip.write(`${JSON.stringify(row)}\n`))
      await new Promise((resolve) => gzip.once("drain", resolve));
  gzip.end();
  await done;
  renameSync(`${path}.part`, path);
}

console.info(`Writing ${rows.length} places and ${lots.length} parking lots`);
await writeLines(
  files.places,
  rows.map((row) => [
    row.id,
    row.name,
    row.kind,
    row.address,
    row.area,
    row.lng,
    row.lat,
    row.rank,
    normalizeSearch(
      [row.name, row.kind === "address" ? "" : row.address, row.area].join(" "),
    ),
  ]),
);
await writeLines(
  files.parking,
  lots.map((lot) => [
    lot.id,
    lot.name,
    lot.kind,
    lot.fee,
    lot.capacity,
    lot.access,
    lot.lng,
    lot.lat,
  ]),
);
if (!process.argv.includes("--files-only"))
  await loadPlaces(process.env.POSTGRES_URL ?? "", files);
console.info("Places done.");
