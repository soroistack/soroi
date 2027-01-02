import type { LngLat, TravelMode } from "@soroi/map-nav";
import { queryOptions } from "@tanstack/react-query";
import { resolvePlaceFn, routeFn, searchFn } from "~/features/map/functions";
import { parkingNearFn } from "~/features/parking/functions";
import { transitFn } from "~/features/transit/functions";

export const placeQuery = (ref: string) =>
  queryOptions({
    queryKey: ["place", ref],
    queryFn: () => resolvePlaceFn({ data: ref }),
    staleTime: Infinity,
  });

export const searchQuery = (q: string, near?: LngLat) =>
  queryOptions({
    queryKey: ["search", q, near?.map((n) => n.toFixed(2)).join(",")],
    queryFn: () => searchFn({ data: { q, near } }),
    staleTime: 5 * 60_000,
  });

export type RouteTime = { departAt?: string; arriveBy?: string };

export const routeQuery = (
  points: LngLat[],
  mode: TravelMode,
  { alternatives = true, ...time }: RouteTime & { alternatives?: boolean } = {},
) =>
  queryOptions({
    queryKey: [
      "route",
      mode,
      points.map((p) => p.map((n) => n.toFixed(5)).join(",")).join(";"),
      alternatives,
      time.departAt ?? "",
      time.arriveBy ?? "",
    ],
    queryFn: () => routeFn({ data: { points, mode, alternatives, ...time } }),
    staleTime: 60_000,
  });

export const transitQuery = (points: LngLat[], time: RouteTime) =>
  queryOptions({
    queryKey: ["transit", points, time.departAt ?? "", time.arriveBy ?? ""],
    queryFn: () =>
      transitFn({ data: { from: points[0]!, to: points.at(-1)!, ...time } }),
    staleTime: 60_000,
  });

export const parkingQuery = (destination: LngLat) =>
  queryOptions({
    queryKey: ["parking", destination.map((n) => n.toFixed(5)).join(",")],
    queryFn: () => parkingNearFn({ data: destination }),
    staleTime: 10 * 60_000,
  });
