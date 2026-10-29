import { LOCATIONS } from "~/features/locations/locations";

// Static for now. Phase 3 adds per-location counts of the workspace's servers and databases.
export function listLocations() {
  return LOCATIONS.map((location) => ({ ...location, serverCount: 0 }));
}
