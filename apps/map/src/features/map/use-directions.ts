import { useQueries, useQuery } from "@tanstack/react-query";
import { splitStops } from "~/features/map/map-url";
import { placeQuery, routeQuery } from "~/features/map/queries";
import { useMapSearch } from "~/features/map/use-map-search";

/** The stops, their places and the routes of the directions in the URL. */
export function useDirections() {
  const { search } = useMapSearch();
  const active = search.dir !== undefined;
  const stops = splitStops(search.dir);
  while (stops.length < 2) stops.push("");
  const mode = search.mode ?? "car";
  const places = useQueries({
    queries: stops.map((ref) => ({
      ...placeQuery(ref),
      enabled: active && Boolean(ref),
    })),
  });
  const points = places.flatMap((p) => (p.data ? [p.data.position] : []));
  const ready = active && points.length === stops.length;
  const routes = useQuery({ ...routeQuery(points, mode), enabled: ready });
  const list = routes.data?.routes ?? [];
  const selected = Math.min(search.r ?? 0, Math.max(0, list.length - 1));
  return {
    active,
    stops,
    mode,
    places,
    points,
    ready,
    routes,
    list,
    selected,
    route: list[selected] ?? null,
  };
}
