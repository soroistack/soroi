import type {
  EmbedMarker,
  LngLat,
  MapLayers,
  NavRoute,
  ToEmbed,
} from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MapTheme } from "~/features/map/map-style";
import { useEffect, useRef, useState } from "react";
import { postToApp } from "~/features/embed/post-to-app";
import { MapCanvas } from "~/features/map/components/MapCanvas";
import { fitLine } from "~/features/map/map-controller";
import { useColorScheme } from "~/features/map/use-color-scheme";
import { useLiveLayers } from "~/features/map/use-live-layers";
import { useMapOverlays } from "~/features/map/use-map-overlays";

// The map without any controls, for the phone app's WebView. The app sends commands with
// postMessage and gets taps back.
export function EmbedMap({ theme: forced }: { theme?: MapTheme }) {
  const system = useColorScheme();
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [version, setVersion] = useState(0);
  const [routes, setRoutes] = useState<{
    routes: NavRoute[];
    selected: number;
  }>({ routes: [], selected: 0 });
  const [markers, setMarkers] = useState<EmbedMarker[]>([]);
  const [puck, setPuck] = useState<LngLat | null>(null);
  const [walk, setWalk] = useState<LngLat[] | null>(null);
  const [layers, setLayers] = useState<MapLayers>({
    traffic: true,
    buses: true,
  });
  const live = useLiveLayers(layers);
  const mapRef = useRef(map);
  mapRef.current = map;

  useMapOverlays(map, version, {
    routes: routes.routes,
    selected: routes.selected,
    walk,
    markers,
    puck,
    ...live,
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== "string") return;
      let message: ToEmbed;
      try {
        message = JSON.parse(event.data) as ToEmbed;
      } catch {
        return;
      }
      const current = mapRef.current;
      switch (message.type) {
        case "routes":
          setRoutes({ routes: message.routes, selected: message.selected });
          break;
        case "markers":
          setMarkers(message.markers);
          break;
        case "walk":
          setWalk(message.line);
          break;
        case "layers":
          setLayers(message.layers);
          break;
        case "fit":
          if (current)
            fitLine(current, message.line, {
              top: 80,
              bottom: message.bottom,
              left: 40,
              right: 40,
            });
          break;
        case "fly":
          current?.flyTo({
            center: message.center,
            zoom: message.zoom,
            duration: 700,
          });
          break;
        case "position":
          setPuck(message.position);
          if (current && message.position && message.follow) {
            current.easeTo({
              center: message.position,
              bearing: message.heading ?? current.getBearing(),
              pitch: 55,
              zoom: 17,
              duration: 900,
              // Keeps the driver in the lower third, so more road ahead shows.
              offset: [0, current.getContainer().clientHeight * 0.22],
            });
          }
          break;
      }
    };
    // Android's WebView sends to `document`, iOS to `window`.
    window.addEventListener("message", onMessage);
    document.addEventListener("message", onMessage as EventListener);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("message", onMessage as EventListener);
    };
  }, []);

  return (
    <div className="fixed inset-0">
      <MapCanvas
        theme={forced ?? system}
        hash={false}
        handlers={{
          onReady: (instance) => {
            setMap(instance);
            setVersion((v) => v + 1);
            postToApp({ type: "ready" });
            instance.on("moveend", () => {
              const c = instance.getCenter();
              postToApp({ type: "moved", center: [c.lng, c.lat] });
            });
          },
          onContextMenu: (position) =>
            postToApp({ type: "longpress", position }),
          onMapClick: () => postToApp({ type: "tap" }),
        }}
      />
    </div>
  );
}
