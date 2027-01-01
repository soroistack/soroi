import type { PlaceResult } from "~/features/places/place-result";
import { env } from "~/platform/env";

// Photon (komoot) searches OpenStreetMap for the whole world, free and without a key.
// Fair use: few requests, a real User-Agent, results kept in memory (see search.ts).
const PHOTON = "https://photon.komoot.io";
const TIMEOUT_MS = 4000;

export type PhotonFeature = {
  geometry: { coordinates: [number, number] };
  properties: {
    osm_type: string;
    osm_id: number;
    osm_key?: string;
    osm_value?: string;
    type?: string;
    name?: string;
    housenumber?: string;
    street?: string;
    locality?: string;
    district?: string;
    city?: string;
    postcode?: string;
    county?: string;
    state?: string;
    country?: string;
  };
};

// Flat-earth metres. Only ranks and labels results, so it may be rough far away.
export function metresBetween(a: [number, number], b: [number, number]) {
  const lat = ((a[1] + b[1]) / 2) * (Math.PI / 180);
  const dx = (a[0] - b[0]) * Math.cos(lat);
  return 111_320 * Math.hypot(dx, a[1] - b[1]);
}

function kindOf(p: PhotonFeature["properties"]) {
  if (p.osm_key === "highway") return "street";
  if (p.type === "house" && !p.name) return "address";
  if (p.osm_key === "boundary" || p.osm_value === "administrative")
    return p.type && p.type !== "other" ? p.type : "area";
  if (!p.osm_value || p.osm_value === "yes") return p.osm_key ?? "place";
  return p.osm_value;
}

/** A Photon feature as a place. Ids are like local ones: "n123", "w456" or "r789". */
export function photonPlace(
  feature: PhotonFeature,
  near?: [number, number],
): PlaceResult {
  const p = feature.properties;
  const address = p.street
    ? [p.street, p.housenumber].filter(Boolean).join(" ")
    : "";
  const name = p.name ?? (address || p.city || p.country || "");
  const town = p.city ?? p.locality ?? p.county;
  const area = [...new Set([town, p.city ? undefined : p.state, p.country])]
    .filter((part): part is string => Boolean(part) && part !== name)
    .join(", ");
  const city = [p.postcode, town].filter(Boolean).join(" ");
  const position: [number, number] = [
    feature.geometry.coordinates[0],
    feature.geometry.coordinates[1],
  ];
  return {
    id: `${p.osm_type.toLowerCase()}${p.osm_id}`,
    name,
    kind: kindOf(p),
    address,
    area,
    position,
    ...(address
      ? { postal: [address, city, p.country].filter(Boolean).join(", ") }
      : {}),
    ...(near ? { distance: Math.round(metresBetween(near, position)) } : {}),
  };
}

async function photon(path: string, params: Record<string, string>) {
  const url = new URL(path, PHOTON);
  url.search = new URLSearchParams({ lang: "en", ...params }).toString();
  const response = await fetch(url, {
    headers: { "user-agent": env.MAP_USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Photon ${response.status}`);
  const body = (await response.json()) as { features: PhotonFeature[] };
  return body.features;
}

// Photon's own order with a pull toward the point: every 5 km away costs one place,
// up to 10. "Rue Neuve 20" near Brussels is then the one in Brussels, not 30 km out.
function rankByDistance(places: PlaceResult[]) {
  const score = (place: PlaceResult, index: number) =>
    index + Math.min(place.distance ?? 0, 50_000) / 5_000;
  return places
    .map((place, index) => ({ place, score: score(place, index) }))
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.place);
}

/** Photon search. Near a point, closer places rank higher. Same places come once. */
export async function photonSearch(
  query: string,
  { near, limit }: { near?: [number, number]; limit: number },
): Promise<PlaceResult[]> {
  const features = await photon("/api/", {
    q: query,
    // Asks for more: one city often comes twice (the place and its boundary), and the
    // nearer matches may sit further down before the ranking below.
    limit: String(limit * 2),
    ...(near
      ? {
          lon: String(near[0]),
          lat: String(near[1]),
          location_bias_scale: "0.1",
        }
      : {}),
  });
  const seen = new Set<string>();
  const places: PlaceResult[] = [];
  for (const feature of features) {
    const place = photonPlace(feature, near);
    const key = `${place.name}|${place.address}|${place.area}`;
    if (!place.name || seen.has(key)) continue;
    seen.add(key);
    places.push(place);
  }
  return rankByDistance(places).slice(0, limit);
}

/** The nearest named thing within about 100 m. */
export async function photonReverse(
  position: [number, number],
): Promise<PlaceResult | null> {
  const [feature] = await photon("/reverse", {
    lon: String(position[0]),
    lat: String(position[1]),
    radius: "0.1",
    limit: "1",
  });
  return feature ? photonPlace(feature, position) : null;
}
