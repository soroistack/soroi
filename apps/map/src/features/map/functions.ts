import type { LngLat, NavRoute } from "@soroi/map-nav";
import type { PlaceResult } from "~/features/places/place-result";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { parsePointRef } from "~/features/map/map-url";
import {
  placeById,
  reversePlace,
  searchPlaces,
} from "~/features/places/server/search";
import { routeQuerySchema } from "~/features/routing/route-query";
import { isRoutingUnavailable } from "~/features/routing/server/graphhopper";
import { planRoutes } from "~/features/routing/server/plan";
import { flowSegments, roadEvents } from "~/features/traffic/server/state";

export const searchFn = createServerFn()
  .validator((data: { q: string; near?: LngLat }) => data)
  .handler(({ data }) =>
    searchPlaces(data.q.slice(0, 120), { near: data.near }),
  );

/** A place for a stop or a place card: a place id, or coordinates named by the nearest address. */
export const resolvePlaceFn = createServerFn()
  .validator((ref: string) => ref.slice(0, 60))
  .handler(async ({ data: ref }): Promise<PlaceResult | null> => {
    const point = parsePointRef(ref);
    if (!point) return placeById(ref);
    const near = await reversePlace(point);
    return {
      id: ref,
      name: near?.kind === "address" ? near.address : (near?.name ?? ref),
      kind: "point",
      address: near?.address ?? "",
      area: near?.area ?? "",
      position: point,
    };
  });

export type RouteResult = { routes: NavRoute[]; error: string | null };

export const routeFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => routeQuerySchema.parse(data))
  .handler(async ({ data }): Promise<RouteResult> => {
    try {
      return { routes: await planRoutes(data), error: null };
    } catch (error) {
      if (isRoutingUnavailable(error))
        return {
          routes: [],
          error: "Routing is offline. Try again in a minute.",
        };
      return { routes: [], error: "No route between these places." };
    }
  });

export const trafficFn = createServerFn().handler(() => ({
  flow: flowSegments(),
  events: roadEvents(),
}));
