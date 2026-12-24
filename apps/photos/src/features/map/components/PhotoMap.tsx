import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import type { PlacedItem } from "~/platform/router-types";
import { useEffect, useRef } from "react";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { mapStyleUrl } from "~/features/map/map-style";
import { mediaUrl } from "~/features/media/media-item";

type Props = {
  items: PlacedItem[];
  focusId?: string;
  onView: (ids: string[]) => void;
  onOpen: (id: string) => void;
  // On a page that scrolls, the map leaves the wheel and one finger to the page.
  inPage?: boolean;
};

// MapLibre moves a marker by setting `transform` on its root element. A transition or a scale on
// that element would animate every move, so the root stays plain and the inner button scales.
function markerElement(item: PlacedItem, count: number) {
  const root = document.createElement("div");
  const element = document.createElement("button");
  element.type = "button";
  element.className =
    "relative block size-12 cursor-pointer overflow-visible rounded-lg border-2 border-white bg-raised shadow-menu transition-transform duration-150 hover:scale-110";
  root.append(element);
  if (item.hasThumb) {
    const image = document.createElement("img");
    image.src = mediaUrl(item.id, "thumb");
    image.alt = "";
    image.className = "size-full rounded-md object-cover";
    element.append(image);
  }
  if (count > 1) {
    const badge = document.createElement("span");
    badge.textContent = String(count);
    badge.className =
      "absolute -top-2 -right-2 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-2xs font-semibold text-accent-ink";
    element.append(badge);
  }
  return root;
}

// MapLibre runs only in the browser and draws outside React, so it lives in an effect.
// Clusters come from the GeoJSON source. Each one shows its newest photo as an HTML marker.
export function PhotoMap({
  items,
  focusId,
  onView,
  onOpen,
  inPage = false,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onView, onOpen });
  callbacks.current = { onView, onOpen };

  useEffect(() => {
    let map: MapLibreMap | null = null;
    let cancelled = false;
    const markers = new Map<string, Marker>();

    void import("maplibre-gl").then((maplibre) => {
      if (cancelled || !container.current) return;
      maplibre.setWorkerUrl(workerUrl);
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const focus = items.find((item) => item.id === focusId);
      const current = new maplibre.Map({
        container: container.current,
        style: mapStyleUrl(dark),
        attributionControl: { compact: true },
        cooperativeGestures: inPage,
        ...(focus
          ? { center: [focus.longitude, focus.latitude], zoom: 13 }
          : { center: [24.75, 59.43], zoom: 3 }),
      });
      map = current;
      current.addControl(
        new maplibre.NavigationControl({ showCompass: false }),
        "top-right",
      );
      if (!focus && items.length) {
        const bounds = new maplibre.LngLatBounds();
        for (const item of items)
          bounds.extend([item.longitude, item.latitude]);
        current.fitBounds(bounds, { padding: 60, maxZoom: 12, duration: 0 });
      }

      current.on("style.load", () => {
        current.addSource("photos", {
          type: "geojson",
          cluster: true,
          clusterRadius: 60,
          clusterMaxZoom: 16,
          // Items come newest first, so the smallest index in a cluster is its newest photo.
          clusterProperties: { newest: ["min", ["get", "index"]] },
          data: {
            type: "FeatureCollection",
            features: items.map((item, index) => ({
              type: "Feature",
              geometry: {
                type: "Point",
                coordinates: [item.longitude, item.latitude],
              },
              properties: { index },
            })),
          },
        });
        current.addLayer({
          id: "photos-hit",
          type: "circle",
          source: "photos",
          paint: { "circle-radius": 0, "circle-opacity": 0 },
        });

        const sync = () => {
          const seen = new Set<string>();
          for (const feature of current.querySourceFeatures("photos")) {
            const props = feature.properties as {
              cluster?: boolean;
              cluster_id?: number;
              point_count?: number;
              newest?: number;
              index?: number;
            };
            const key = props.cluster
              ? `c${props.cluster_id}`
              : `p${props.index}`;
            if (seen.has(key)) continue;
            seen.add(key);
            if (markers.has(key)) continue;
            const item = items[props.cluster ? props.newest! : props.index!];
            if (!item) continue;
            const element = markerElement(item, props.point_count ?? 1);
            const [lng, lat] = (
              feature.geometry as unknown as { coordinates: [number, number] }
            ).coordinates;
            element.addEventListener("click", (event) => {
              event.stopPropagation();
              if (!props.cluster) return callbacks.current.onOpen(item.id);
              void (current.getSource("photos") as GeoJSONSource)
                .getClusterExpansionZoom(props.cluster_id!)
                .then((zoom) =>
                  current.easeTo({
                    center: [lng, lat],
                    zoom: Math.min(zoom, 17),
                  }),
                );
            });
            markers.set(
              key,
              new maplibre.Marker({ element })
                .setLngLat([lng, lat])
                .addTo(current),
            );
          }
          for (const [key, marker] of markers) {
            if (seen.has(key)) continue;
            marker.remove();
            markers.delete(key);
          }
        };

        const report = () => {
          const bounds = current.getBounds();
          callbacks.current.onView(
            items
              .filter((item) =>
                bounds.contains([item.longitude, item.latitude]),
              )
              .map((item) => item.id),
          );
        };
        current.on("render", () => {
          if (current.isSourceLoaded("photos")) sync();
        });
        current.on("moveend", report);
        report();
      });
    });

    return () => {
      cancelled = true;
      for (const marker of markers.values()) marker.remove();
      map?.remove();
    };
    // The map is made once per list. Moving it is MapLibre's own state.
  }, [items, focusId, inPage]);

  return <div ref={container} className="size-full" />;
}
