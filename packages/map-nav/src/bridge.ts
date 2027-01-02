import type { LngLat } from "./geo";
import type { NavRoute } from "./route";

// Messages between the phone app and the map page it shows in a WebView (/embed).

export type EmbedMarker = {
  role: "from" | "to" | "via" | "place" | "parking";
  position: LngLat;
  selected?: boolean;
};

export type MapLayers = { traffic: boolean; buses: boolean };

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
  | { type: "layers"; layers: MapLayers };

export type FromEmbed =
  | { type: "ready" }
  | { type: "longpress"; position: LngLat }
  | { type: "tap" }
  | { type: "moved"; center: LngLat };
