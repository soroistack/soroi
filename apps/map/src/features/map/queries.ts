import type { LngLat, TravelMode } from "@soroi/map-nav";
import { queryOptions } from "@tanstack/react-query";
import {
  resolvePlaceFn,
  routeFn,
  searchFn,
  trafficFn,
} from "~/features/map/functions";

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

export const routeQuery = (points: LngLat[], mode: TravelMode) =>
  queryOptions({
    queryKey: [
      "route",
      mode,
      points.map((p) => p.map((n) => n.toFixed(5)).join(",")).join(";"),
    ],
    queryFn: () => routeFn({ data: { points, mode, alternatives: true } }),
    staleTime: 60_000,
  });

export const trafficQuery = () =>
  queryOptions({
    queryKey: ["traffic"],
    queryFn: () => trafficFn(),
    refetchInterval: 30_000,
    staleTime: 20_000,
  });
