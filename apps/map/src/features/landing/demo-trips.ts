import type { LngLat, NavRoute, TravelMode } from "@soroi/map-nav";
import type { ParkingLot } from "~/features/parking/parking-lot";
import type { PlaceResult } from "~/features/places/place-result";
import trips from "~/features/landing/demo-trips.json";

// Trips the app's own router planned once for this page, with a jam put on Pirita tee.
// The page never asks the search or route services.
interface DemoTrips {
  garden: {
    results: PlaceResult[];
    free: NavRoute;
    jammed: NavRoute[];
    jam: LngLat[];
    // Shares of a route's length: where the jam starts, and where the way around turns off.
    jamAt: number;
    forkOnFree: number;
    forkOnAround: number;
  };
  kumu: Record<TravelMode, NavRoute[]>;
  square: {
    place: { name: string; position: LngLat };
    direct: NavRoute[];
    lots: ParkingLot[];
    // The drive to each lot and the walk from it, in the order of the lots.
    drives: NavRoute[][];
    walks: NavRoute[];
  };
}

export const demoTrips = trips as unknown as DemoTrips;

export const START_NAME = "Vana-Kalamaja 10";

const leave = new Date(2026, 11, 23, 17, 20).getTime();

export function leavingAt(route: NavRoute, departure = leave): NavRoute {
  return {
    ...route,
    departure,
    arrival: departure + route.duration * 1000,
  };
}
