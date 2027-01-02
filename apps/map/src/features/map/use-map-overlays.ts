import type { LngLat, NavRoute } from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MapMarker } from "~/features/map/map-controller";
import type { Bus } from "~/features/traffic/bus";
import type { FlowSegment } from "~/features/traffic/road-event";
import type { TransitTrip } from "~/features/transit/trip";
import { useEffect, useRef } from "react";
import {
  glideBuses,
  setFlow,
  setMarkers,
  setPuck,
  setRoutes,
  setTrip,
  setWalk,
} from "~/features/map/map-controller";

type Overlays = {
  routes: NavRoute[];
  selected: number;
  walk?: LngLat[] | null;
  trip?: TransitTrip | null;
  markers: MapMarker[];
  puck: LngLat | null;
  flow: Pick<FlowSegment, "line" | "level">[];
  buses: Bus[];
};

// Pushes React state into the imperative map. `version` changes after a style reload,
// which drops every source, so all data is set again.
export function useMapOverlays(
  map: MapLibreMap | null,
  version: number,
  overlays: Overlays,
) {
  const {
    routes,
    selected,
    walk = null,
    trip = null,
    markers,
    puck,
    flow,
    buses,
  } = overlays;
  useEffect(() => {
    if (map) setRoutes(map, routes, selected);
  }, [map, version, routes, selected]);
  useEffect(() => {
    if (map) setWalk(map, walk);
  }, [map, version, walk]);
  useEffect(() => {
    if (map) setTrip(map, trip);
  }, [map, version, trip]);
  useEffect(() => {
    if (map) setMarkers(map, markers);
  }, [map, version, markers]);
  useEffect(() => {
    if (map) setPuck(map, puck);
  }, [map, version, puck]);
  useEffect(() => {
    if (map) setFlow(map, flow);
  }, [map, version, flow]);
  const busesDrawnAt = useRef(new Map<string, LngLat>());
  useEffect(
    () => (map ? glideBuses(map, busesDrawnAt.current, buses) : undefined),
    [map, version, buses],
  );
}
