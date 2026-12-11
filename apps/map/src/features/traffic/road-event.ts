export type LngLat = [lng: number, lat: number];

export type RoadEventKind =
  | "closure"
  | "one-way-closed"
  | "speed-limited"
  | "roadworks"
  | "camera";

/** Something on the road that drivers should know about. Shared by the server and the map. */
export type RoadEvent = {
  id: string;
  kind: RoadEventKind;
  position: LngLat;
  // The affected stretch of road, when the source gives one.
  line: LngLat[] | null;
  title: string;
  detail: string;
  // Speed limit of a camera or a speed-limited stretch.
  kmh: number | null;
  until: string | null;
  source: "tarktee" | "tallinn";
};

export type FlowLevel = "slow" | "jam";

/** A short piece of road with traffic slower than normal. */
export type FlowSegment = {
  line: LngLat[];
  level: FlowLevel;
  // Observed speed as a share of the free-flow speed, 0 to 1.
  ratio: number;
  observations: number;
};
