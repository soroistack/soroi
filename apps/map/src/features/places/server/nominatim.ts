import type { PlaceResult } from "~/features/places/place-result";
import { env } from "~/platform/env";

// Nominatim finds a place by its OSM id, which Photon cannot. Its usage policy allows one
// request per second, so it is used only for links to places the server has not seen.
const NOMINATIM = "https://nominatim.openstreetmap.org/lookup";

type Lookup = {
  lat: string;
  lon: string;
  name?: string;
  category?: string;
  type?: string;
  address?: Record<string, string>;
};

let lastCall = 0;

/** A place by id like "n123", "w456" or "r789". Null when it is unknown or the limit hit. */
export async function nominatimPlace(id: string): Promise<PlaceResult | null> {
  if (Date.now() - lastCall < 1000) return null;
  lastCall = Date.now();
  const url = new URL(NOMINATIM);
  url.search = new URLSearchParams({
    osm_ids: id.toUpperCase(),
    format: "jsonv2",
    addressdetails: "1",
    "accept-language": "en",
  }).toString();
  const response = await fetch(url, {
    headers: { "user-agent": env.MAP_USER_AGENT },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return null;
  const [found] = (await response.json()) as Lookup[];
  if (!found) return null;
  const a = found.address ?? {};
  const address = a.road
    ? [a.road, a.house_number].filter(Boolean).join(" ")
    : "";
  const name = found.name || address || id;
  const town = a.city ?? a.town ?? a.village;
  const city = [a.postcode, town].filter(Boolean).join(" ");
  return {
    id,
    name,
    kind:
      found.type === "house" || !found.name
        ? "address"
        : (found.type ?? "place"),
    address,
    area: [town, a.country].filter((part) => part && part !== name).join(", "),
    position: [Number(found.lon), Number(found.lat)],
    ...(address
      ? { postal: [address, city, a.country].filter(Boolean).join(", ") }
      : {}),
  };
}
