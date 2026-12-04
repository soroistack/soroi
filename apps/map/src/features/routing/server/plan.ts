import type { NavRoute } from "@soroi/map-nav";
import type { RouteQuery } from "~/features/routing/server/graphhopper";
import { fetchRoutes, toNavRoute } from "~/features/routing/server/graphhopper";
import { flowSegments, roadEvents } from "~/features/traffic/server/state";
import { trafficModel } from "~/features/traffic/server/traffic-model";

/** Routes for the query with today's traffic, fastest first. */
export async function planRoutes(query: RouteQuery): Promise<NavRoute[]> {
  const events = roadEvents();
  const traffic =
    query.mode === "car" ? trafficModel(events, flowSegments()) : null;
  const paths = await fetchRoutes(query, traffic);
  const cameras = events.filter((event) => event.kind === "camera");
  return paths
    .map((path) => toNavRoute(path, query.mode, cameras))
    .sort((a, b) => a.duration - b.duration);
}
