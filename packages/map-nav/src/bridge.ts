import type { LngLat } from "./geo";
import type { NavRoute } from "./route";

// Messages between the phone app and the map page it shows in a WebView (/embed).

export type EmbedMarker = {
  role: "from" | "to" | "via" | "place";
  position: LngLat;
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
  | { type: "traffic"; on: boolean }
  | { type: "fly"; center: LngLat; zoom: number };

export type FromEmbed =
  | { type: "ready" }
  | { type: "longpress"; position: LngLat }
  | { type: "tap" }
  | { type: "moved"; center: LngLat };
