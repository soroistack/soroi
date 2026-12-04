import type { LngLat } from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MapTheme } from "~/features/map/map-style";
import { useEffect, useRef } from "react";
import { addOverlays } from "~/features/map/map-controller";
import { mapStyle } from "~/features/map/map-style";

import "maplibre-gl/dist/maplibre-gl.css";

const TALLINN: LngLat = [24.7536, 59.437];

export type MapHandlers = {
  // Called after the first load and after every theme change, once the overlays exist.
  onReady: (map: MapLibreMap) => void;
  onContextMenu?: (position: LngLat, point: { x: number; y: number }) => void;
  onEventClick?: (id: string) => void;
  onMapClick?: () => void;
};

// MapLibre is an imperative library, so the map lives in an effect. Everything we draw on it
// goes through map-controller.ts.
export function MapCanvas({
  theme,
  hash = true,
  interactive = true,
  handlers,
}: {
  theme: MapTheme;
  hash?: boolean;
  interactive?: boolean;
  handlers: MapHandlers;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const themeRef = useRef(theme);

  useEffect(() => {
    let cancelled = false;
    // MapLibre touches `window` when it loads, so it loads in the browser only.
    void import("maplibre-gl").then(({ default: maplibregl }) => {
      if (cancelled || !container.current) return;
      const map = new maplibregl.Map({
        container: container.current,
        style: mapStyle(window.location.origin, themeRef.current),
        center: TALLINN,
        zoom: 12,
        hash,
        interactive,
        attributionControl: { compact: true },
        dragRotate: true,
      });
      mapRef.current = map;
      if (interactive) {
        map.addControl(
          new maplibregl.NavigationControl({ visualizePitch: true }),
          "bottom-right",
        );
        map.addControl(
          new maplibregl.ScaleControl({ unit: "metric" }),
          "bottom-left",
        );
      }
      map.on("style.load", () => {
        addOverlays(map, themeRef.current);
        handlersRef.current.onReady(map);
      });
      map.on("contextmenu", (event) => {
        handlersRef.current.onContextMenu?.(
          [event.lngLat.lng, event.lngLat.lat],
          event.point,
        );
      });
      map.on("click", (event) => {
        const [hit] = map.queryRenderedFeatures(event.point, {
          layers: ["events"],
        });
        const id = hit?.properties?.id;
        if (typeof id === "string") handlersRef.current.onEventClick?.(id);
        else handlersRef.current.onMapClick?.();
      });
      for (const layer of ["events"]) {
        map.on(
          "mouseenter",
          layer,
          () => (map.getCanvas().style.cursor = "pointer"),
        );
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [hash, interactive]);

  useEffect(() => {
    if (themeRef.current === theme) return;
    themeRef.current = theme;
    mapRef.current?.setStyle(mapStyle(window.location.origin, theme), {
      diff: false,
    });
  }, [theme]);

  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" />
    </div>
  );
}
