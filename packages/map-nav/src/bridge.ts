import type { LngLat } from "./geo";
import type { NavRoute } from "./route";

// Messages between the phone app and the map page it shows in a WebView (/embed).

export type EmbedMarker = {
  role: "from" | "to" | "via" | "place" | "parking";
  position: LngLat;
  selected?: boolean;
};

// A person who shares their location (Soroi Find). `accuracy` is in metres and draws a halo.
export type EmbedPerson = {
  id: string;
  initials: string;
  color: string;
  position: LngLat;
  accuracy: number | null;
  // An old fix is drawn faded.
  stale: boolean;
};

export type ToEmbed =
  | { type: "routes"; routes: NavRoute[]; selected: number }
  | { type: "markers"; markers: EmbedMarker[] }
  | { type: "fit"; line: LngLat[]; bottom: number }
  // `follow` turns the camera with the driver: heading up, tilted, close.
  | {
      type: "position";
      position: LngLat | null;
      heading: number | null;
      follow: boolean;
    }
  // The dashed walk from a parking lot to the destination.
  | { type: "walk"; line: LngLat[] | null }
  | { type: "fly"; center: LngLat; zoom: number }
  | { type: "people"; people: EmbedPerson[] }
  | { type: "fitPoints"; points: LngLat[]; bottom: number };

export type FromEmbed =
  | { type: "ready" }
  | { type: "longpress"; position: LngLat }
  | { type: "tap" }
  | { type: "moved"; center: LngLat }
  | { type: "person"; id: string };
