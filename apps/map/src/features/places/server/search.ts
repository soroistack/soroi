import type { PlaceResult } from "~/features/places/place-result";
import { addressAt } from "~/features/places/server/address-register";
import {
  localPlaceById,
  reverseLocalPlace,
  searchLocalPlaces,
} from "~/features/places/server/local-search";
import { nominatimPlace } from "~/features/places/server/nominatim";
import { photonReverse, photonSearch } from "~/features/places/server/photon";

const PLACE_ID = /^[nwr]\d{1,12}$/;
const SEARCH_TTL_MS = 10 * 60_000;

// Places Photon returned, by id. A stop in a link is a place id, and Photon cannot look
// one up, so the server keeps what it has shown. Oldest entries go first.
const places = new Map<string, PlaceResult>();
const searches = new Map<string, { at: number; results: PlaceResult[] }>();

function keep<K, V>(map: Map<K, V>, key: K, value: V, max: number) {
  map.delete(key);
  map.set(key, value);
  if (map.size > max) map.delete(map.keys().next().value as K);
}

/**
 * Places for a search box query, worldwide through Photon. When Photon fails or finds
 * nothing, the local import answers, which also knows Estonian short forms like "mnt".
 */
export async function searchPlaces(
  query: string,
  { near, limit = 8 }: { near?: [number, number]; limit?: number } = {},
): Promise<PlaceResult[]> {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < 2) return [];
  const key = `${q.toLowerCase()}|${near?.map((n) => n.toFixed(2)).join(",")}|${limit}`;
  const cached = searches.get(key);
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) return cached.results;
  let results: PlaceResult[] = [];
  try {
    results = await photonSearch(q, { near, limit });
  } catch (error) {
    console.warn("Photon search failed:", error);
  }
  if (!results.length) return searchLocalPlaces(q, { near, limit });
  for (const place of results) keep(places, place.id, place, 5000);
  keep(searches, key, { at: Date.now(), results }, 500);
  return results;
}

/**
 * The best named thing at a point. Estonia from the address register, then the local
 * import, elsewhere from Photon.
 */
export async function reversePlace(
  position: [number, number],
): Promise<PlaceResult | null> {
  const official = await addressAt(position);
  if (official)
    return { id: position.join(","), kind: "address", position, ...official };
  const local = await reverseLocalPlace(position);
  if (local) return local;
  try {
    return await photonReverse(position);
  } catch (error) {
    console.warn("Photon reverse failed:", error);
    return null;
  }
}

const WITHOUT_ADDRESS = new Set([
  "country",
  "state",
  "county",
  "district",
  "locality",
  "city",
  "town",
  "village",
  "suburb",
  "quarter",
  "neighbourhood",
  "hamlet",
  "island",
  "isolated_dwelling",
  "street",
]);

export async function placeById(id: string): Promise<PlaceResult | null> {
  const place = await findPlace(id);
  if (!place || WITHOUT_ADDRESS.has(place.kind)) return place;
  const official = await addressAt(place.position);
  return official ? { ...place, postal: official.postal } : place;
}

async function findPlace(id: string): Promise<PlaceResult | null> {
  if (!PLACE_ID.test(id)) return null;
  const known = (await localPlaceById(id)) ?? places.get(id);
  if (known) return known;
  try {
    const found = await nominatimPlace(id);
    if (found) keep(places, id, found, 5000);
    return found;
  } catch (error) {
    console.warn("Nominatim lookup failed:", error);
    return null;
  }
}
