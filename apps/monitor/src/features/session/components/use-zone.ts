import { getRouteApi } from "@tanstack/react-router";

const root = getRouteApi("__root__");

// The time zone the page prints times in. See features/session/time-zone.ts.
export function useZone() {
  return root.useLoaderData().zone;
}
