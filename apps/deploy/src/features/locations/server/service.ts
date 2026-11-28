import type { DbOrTx } from "~/platform/db";
import { countByLocation } from "~/features/cloud-resources/server/service";
import { LOCATIONS } from "~/features/locations/locations";

// The static catalog of locations, without any workspace data.
export function listLocations() {
  return LOCATIONS.map((location) => ({ ...location }));
}

// Every location with the workspace's own servers and its managed databases in it.
export async function listWorkspaceLocations(db: DbOrTx, workspaceId: string) {
  const [servers, databases] = await Promise.all([
    countByLocation(db, workspaceId, "server", "own"),
    countByLocation(db, workspaceId, "server", "databases"),
  ]);
  return LOCATIONS.map((location) => ({
    ...location,
    serverCount: servers.get(location.code) ?? 0,
    databaseCount: databases.get(location.code) ?? 0,
  }));
}
