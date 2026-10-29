import type { DbOrTx } from "~/platform/db";
import { countByLocation } from "~/features/cloud-resources/server/service";
import { LOCATIONS } from "~/features/locations/locations";

// The static catalog of locations, without any workspace data.
export function listLocations() {
  return LOCATIONS.map((location) => ({ ...location }));
}

// Every location with the workspace's live servers in it. Databases come with managed Postgres.
export async function listWorkspaceLocations(db: DbOrTx, workspaceId: string) {
  const servers = await countByLocation(db, workspaceId, "server");
  return LOCATIONS.map((location) => ({
    ...location,
    serverCount: servers.get(location.code) ?? 0,
    databaseCount: 0,
  }));
}
