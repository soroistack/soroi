import type { LngLat } from "~/features/traffic/road-event";

export type Bus = {
  id: string;
  kind: "bus" | "tram";
  line: string;
  position: LngLat;
  headingDegrees: number;
};
