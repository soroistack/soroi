import type { LngLat } from "@soroi/map-nav";

export type Vehicle = "bus" | "tram" | "train" | "ferry";

export type WalkLeg = {
  kind: "walk";
  departure: number;
  arrival: number;
  metres: number;
  to: string | null;
  line: LngLat[];
};

export type RideLeg = {
  kind: "ride";
  vehicle: Vehicle;
  name: string;
  headsign: string;
  from: string;
  to: string;
  stops: number;
  departure: number;
  arrival: number;
  line: LngLat[];
};

export type TransitTrip = {
  departure: number;
  arrival: number;
  legs: (WalkLeg | RideLeg)[];
};

export type TransitResult = { trips: TransitTrip[]; error: string | null };
