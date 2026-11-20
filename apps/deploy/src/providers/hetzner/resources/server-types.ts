import type { CloudClient, CloudResponse } from "~/providers/hetzner/client";
import type { Deprecation } from "~/providers/hetzner/resources/deprecation";
import { catchNotFound } from "~/providers/hetzner/errors";
import { fetchAllPages } from "~/providers/hetzner/paginate";
import { toDeprecation } from "~/providers/hetzner/resources/deprecation";

type RawServerType = CloudResponse<"/server_types">["server_types"][number];

export interface ServerTypeLocation {
  location: string;
  available: boolean;
  recommended: boolean;
  deprecation: Deprecation | null;
}

// Prices are not here on purpose. They come from the pricing resource.
export interface ServerType {
  id: number;
  name: string;
  description: string;
  category: string | null;
  cores: number;
  memoryGb: number;
  diskGb: number;
  architecture: RawServerType["architecture"];
  cpuType: RawServerType["cpu_type"];
  storageType: RawServerType["storage_type"];
  deprecation: Deprecation | null;
  locations: ServerTypeLocation[];
}

export function toServerType(raw: RawServerType): ServerType {
  return {
    id: raw.id,
    name: raw.name,
    description: raw.description,
    category: raw.category ?? null,
    cores: raw.cores,
    memoryGb: raw.memory,
    diskGb: raw.disk,
    architecture: raw.architecture,
    cpuType: raw.cpu_type,
    storageType: raw.storage_type,
    deprecation: toDeprecation(raw.deprecation),
    locations: raw.locations.map((location) => ({
      location: location.name,
      available: location.available,
      recommended: location.recommended,
      deprecation: toDeprecation(location.deprecation),
    })),
  };
}

// A server type can be ordered in a location only when that location lists it as available.
export function isOrderableIn(serverType: ServerType, location: string) {
  return serverType.locations.some(
    (entry) => entry.location === location && entry.available,
  );
}

// Sold in the location but out of stock right now. Dokkr can wait for stock and order it then.
export function isQueueableIn(serverType: ServerType, location: string) {
  if (serverType.deprecation !== null) return false;
  return serverType.locations.some(
    (entry) =>
      entry.location === location &&
      !entry.available &&
      entry.deprecation === null,
  );
}

export function listServerTypes(client: CloudClient) {
  return fetchAllPages(
    (page) => client.get("/server_types", { query: page }),
    (body) => body.server_types.map(toServerType),
  );
}

export function getServerType(client: CloudClient, id: number) {
  return catchNotFound(async () => {
    const body = await client.get("/server_types/{id}", { path: { id } });
    return toServerType(body.server_type);
  });
}
