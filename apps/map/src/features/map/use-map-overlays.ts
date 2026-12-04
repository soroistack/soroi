import type { LngLat, NavRoute } from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MarkerRole } from "~/features/map/map-controller";
import type { FlowSegment, RoadEvent } from "~/features/traffic/road-event";
import { useEffect } from "react";
import {
  setMarkers,
  setPuck,
  setRoutes,
  setTraffic,
} from "~/features/map/map-controller";

type Overlays = {
  routes: NavRoute[];
  selected: number;
  flow: FlowSegment[];
  events: RoadEvent[];
  markers: { role: MarkerRole; position: LngLat }[];
  puck: LngLat | null;
};

// Pushes React state into the imperative map. `version` changes after a style reload,
// which drops every source, so all data is set again.
export function useMapOverlays(
  map: MapLibreMap | null,
  version: number,
  overlays: Overlays,
) {
  const { routes, selected, flow, events, markers, puck } = overlays;
  useEffect(() => {
    if (map) setRoutes(map, routes, selected);
  }, [map, version, routes, selected]);
  useEffect(() => {
    if (map) setTraffic(map, flow, events);
  }, [map, version, flow, events]);
  useEffect(() => {
    if (map) setMarkers(map, markers);
  }, [map, version, markers]);
  useEffect(() => {
    if (map) setPuck(map, puck);
  }, [map, version, puck]);
}
