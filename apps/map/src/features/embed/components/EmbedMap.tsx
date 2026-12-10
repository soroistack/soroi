import type {
  EmbedMarker,
  EmbedPerson,
  LngLat,
  NavRoute,
  ToEmbed,
} from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MapTheme } from "~/features/map/map-style";
import { useEffect, useRef, useState } from "react";
import { postToApp } from "~/features/embed/post-to-app";
import { MapCanvas } from "~/features/map/components/MapCanvas";
import { fitLine, setPeople } from "~/features/map/map-controller";
import { useColorScheme } from "~/features/map/use-color-scheme";
import { useMapOverlays } from "~/features/map/use-map-overlays";

const peopleClicks = new WeakSet<MapLibreMap>();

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
  const [people, setPeopleState] = useState<EmbedPerson[]>([]);
  const mapRef = useRef(map);
  mapRef.current = map;

  useMapOverlays(map, version, {
    routes: routes.routes,
    selected: routes.selected,
    walk,
    markers,
    puck,
  });

  useEffect(() => {
    if (map) setPeople(map, people);
  }, [map, version, people]);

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
        case "people":
          setPeopleState(message.people);
          break;
        case "fitPoints":
          // One point zooms to the street, more points fit all of them.
          if (current && message.points.length === 1)
            current.flyTo({
              center: message.points[0]!,
              zoom: 15,
              duration: 600,
            });
          else if (current)
            fitLine(current, message.points, {
              top: 80,
              bottom: message.bottom,
              left: 60,
              right: 60,
            });
          break;
        case "walk":
          setWalk(message.line);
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
            // onReady runs again after a theme change on the same map.
            if (!peopleClicks.has(instance)) {
              peopleClicks.add(instance);
              instance.on("click", "people", (event) => {
                const id = event.features?.[0]?.properties?.id;
                if (typeof id === "string") postToApp({ type: "person", id });
              });
            }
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
