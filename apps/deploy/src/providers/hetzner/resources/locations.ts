import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";

type RawLocation = CloudResponse<"/locations">["locations"][number];

export interface CloudLocation {
  id: number;
  name: string;
  description: string;
  country: string;
  city: string;
  latitude: number;
  longitude: number;
  networkZone: string;
}

export function toCloudLocation(raw: RawLocation): CloudLocation {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description,
    country: raw.country,
    city: raw.city,
    latitude: raw.latitude,
    longitude: raw.longitude,
    networkZone: raw.network_zone,
  };
}

export function listLocations(client: CloudClient) {
  return fetchAllPages(
    (page) => client.get("/locations", { query: page }),
    (body) => body.locations.map(toCloudLocation),
  );
}

export function getLocation(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/locations/{id}", { path: { id } });
    return toCloudLocation(body.location);
  });
}
