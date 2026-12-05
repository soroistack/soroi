import type { LngLat } from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MapMarker } from "~/features/map/map-controller";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppHeader } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ContextMenu } from "~/features/map/components/ContextMenu";
import { MapButtons } from "~/features/map/components/MapButtons";
import { MapCanvas } from "~/features/map/components/MapCanvas";
import { MapPanel } from "~/features/map/components/MapPanel";
import { locate } from "~/features/map/locate";
import { fitLine } from "~/features/map/map-controller";
import { placeQuery } from "~/features/map/queries";
import { useColorScheme } from "~/features/map/use-color-scheme";
import { useDirections } from "~/features/map/use-directions";
import { useMapOverlays } from "~/features/map/use-map-overlays";
import { useMapSearch } from "~/features/map/use-map-search";
import { openWorkspace, signOut } from "~/features/session/functions";
import { accountLoginUrl } from "~/platform/account-links";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

const route = getRouteApi("/");

export function MapScreen() {
  const { session } = route.useRouteContext();
  const theme = useColorScheme();
  const { search } = useMapSearch();
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const [styleVersion, setStyleVersion] = useState(0);
  const [menu, setMenu] = useState<{
    position: LngLat;
    point: { x: number; y: number };
  } | null>(null);
  const [me, setMe] = useState<LngLat | null>(null);

  const directions = useDirections();
  const place = useQuery({
    ...placeQuery(search.place ?? ""),
    enabled: Boolean(search.place) && !directions.active,
  });

  const markers = useMemo(() => {
    const out: MapMarker[] = [];
    if (directions.active) {
      directions.places.forEach((p, index) => {
        if (!p.data) return;
        const role =
          index === 0
            ? "from"
            : index === directions.places.length - 1
              ? "to"
              : "via";
        out.push({ role, position: p.data.position });
      });
      for (const lot of directions.lots.data ?? []) {
        if (!directions.parking) break;
        out.push({
          role: "parking",
          position: lot.position,
          selected: lot.id === directions.lot?.id,
        });
      }
    } else if (place.data) {
      out.push({ role: "place", position: place.data.position });
    }
    return out;
  }, [
    directions.active,
    directions.places,
    directions.parking,
    directions.lots.data,
    directions.lot,
    place.data,
  ]);

  useMapOverlays(map, styleVersion, {
    routes: directions.active ? directions.list : [],
    selected: directions.selected,
    walk: directions.active ? (directions.walk?.coordinates ?? null) : null,
    markers,
    puck: me,
  });

  // A new route list or another choice moves the map to the chosen route.
  const routeLine = directions.route?.coordinates;
  useEffect(() => {
    if (!map || !routeLine) return;
    const wide = window.innerWidth >= 640;
    fitLine(
      map,
      routeLine,
      wide
        ? { top: 60, bottom: 60, left: 420, right: 70 }
        : { top: 60, bottom: 400, left: 40, right: 40 },
    );
  }, [map, routeLine]);

  const placePosition = place.data?.position;
  useEffect(() => {
    if (map && placePosition)
      map.flyTo({
        center: placePosition,
        zoom: Math.max(map.getZoom(), 15),
        duration: 800,
      });
  }, [map, placePosition]);

  const locateMe = useCallback(async () => {
    const here = await locate();
    if (here) {
      setMe(here);
      map?.flyTo({ center: here, zoom: 15, duration: 800 });
    }
    return here;
  }, [map]);

  const near =
    me ??
    (map ? ([map.getCenter().lng, map.getCenter().lat] as LngLat) : undefined);

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader
          app="map"
          domain={SOROI_DOMAIN}
          workspaces={
            session
              ? {
                  workspaces: session.workspaces,
                  currentId: session.workspace?.id ?? null,
                  onSwitch: openWorkspace,
                  reloadTo: "/",
                }
              : null
          }
          actions={
            session ? null : (
              <a
                href={accountLoginUrl("/")}
                className="text-fg-muted hover:text-fg rounded-lg px-3 py-1.5 text-sm font-medium"
              >
                Sign in
              </a>
            )
          }
          user={session?.user}
          onSignOut={session ? signOut : undefined}
        />
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <MapCanvas
          theme={theme}
          handlers={{
            onReady: (instance) => {
              setMap(instance);
              setStyleVersion((v) => v + 1);
            },
            onContextMenu: (position, point) => setMenu({ position, point }),
            onMapClick: () => setMenu(null),
          }}
        />
        <MapPanel near={near} locate={locateMe} />
        <MapButtons onLocate={() => void locateMe()} />
        {menu ? (
          <ContextMenu
            position={menu.position}
            point={menu.point}
            onClose={() => setMenu(null)}
          />
        ) : null}
      </main>
    </div>
  );
}
