import type { RouteTime } from "~/features/map/queries";
import { useQueries, useQuery } from "@tanstack/react-query";
import { splitStops } from "~/features/map/map-url";
import {
  parkingQuery,
  placeQuery,
  routeQuery,
  transitQuery,
} from "~/features/map/queries";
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
  const destination = ready ? points.at(-1)! : null;

  const parking = mode === "car" && Boolean(search.park);
  const lots = useQuery({
    ...parkingQuery(destination ?? [0, 0]),
    enabled: parking && Boolean(destination),
  });
  const lotList = lots.data ?? [];
  const lot = parking
    ? (lotList.find((l) => l.id === search.lot) ?? lotList[0] ?? null)
    : null;
  const walk = useQuery({
    ...routeQuery(
      lot && destination ? [lot.position, destination] : [],
      "foot",
      { alternatives: false },
    ),
    enabled: Boolean(lot && destination),
  });
  const walkRoute = walk.data?.routes[0] ?? null;

  const at = search.at ? new Date(search.at) : null;
  const time: RouteTime = {};
  if (at && search.when === "arrive") {
    // With parking, the car must reach the lot early enough to walk the rest.
    const walkMs = (walkRoute?.duration ?? 0) * 1000;
    time.arriveBy = new Date(at.getTime() - walkMs).toISOString();
  } else if (at) {
    time.departAt = at.toISOString();
  }
  const carPoints = lot ? [...points.slice(0, -1), lot.position] : points;
  const waitsForLot =
    parking && (lots.isPending || (lot !== null && walk.isPending));
  const transit = mode === "transit";
  const routes = useQuery({
    ...routeQuery(carPoints, transit ? "foot" : mode, time),
    enabled: ready && !transit && !waitsForLot,
  });
  const trips = useQuery({
    ...transitQuery(points, time),
    enabled: ready && transit,
  });
  const list = (transit ? undefined : routes.data?.routes) ?? [];
  const tripList = (transit ? trips.data?.trips : undefined) ?? [];
  const selected = Math.min(
    search.r ?? 0,
    Math.max(0, (transit ? tripList : list).length - 1),
  );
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
    trips,
    tripList,
    trip: tripList[selected] ?? null,
    parking,
    lots,
    lot,
    walk: walkRoute,
  };
}
