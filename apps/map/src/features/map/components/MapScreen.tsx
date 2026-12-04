import type { LngLat, NavRoute } from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { MarkerRole } from "~/features/map/map-controller";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppHeader } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ContextMenu } from "~/features/map/components/ContextMenu";
import { MapButtons } from "~/features/map/components/MapButtons";
import { MapCanvas } from "~/features/map/components/MapCanvas";
import { MapPanel } from "~/features/map/components/MapPanel";
import { NavigationOverlay } from "~/features/map/components/NavigationOverlay";
import { locate } from "~/features/map/locate";
import { fitLine } from "~/features/map/map-controller";
import { placeQuery, trafficQuery } from "~/features/map/queries";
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
  const [eventId, setEventId] = useState<string | null>(null);
  const [driving, setDriving] = useState<NavRoute | null>(null);
  const [me, setMe] = useState<LngLat | null>(null);
  const [drivePuck, setDrivePuck] = useState<LngLat | null>(null);
  const [showTraffic, setShowTraffic] = useState(true);

  const traffic = useQuery(trafficQuery());
  const directions = useDirections();
  const place = useQuery({
    ...placeQuery(search.place ?? ""),
    enabled: Boolean(search.place) && !directions.active,
  });

  const events = traffic.data?.events ?? [];
  const selectedEvent = events.find((event) => event.id === eventId) ?? null;

  const markers = useMemo(() => {
    const out: { role: MarkerRole; position: LngLat }[] = [];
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
    } else if (place.data) {
      out.push({ role: "place", position: place.data.position });
    }
    return out;
  }, [directions.active, directions.places, place.data]);

  useMapOverlays(map, styleVersion, {
    routes: directions.active ? directions.list : [],
    selected: directions.selected,
    flow: showTraffic ? (traffic.data?.flow ?? []) : [],
    events: showTraffic ? events : [],
    markers,
    puck: drivePuck ?? me,
  });

  // A new route list or another choice moves the map to the chosen route.
  const routeLine = directions.route?.coordinates;
  useEffect(() => {
    if (!map || !routeLine || driving) return;
    const wide = window.innerWidth >= 640;
    fitLine(
      map,
      routeLine,
      wide
        ? { top: 60, bottom: 60, left: 420, right: 70 }
        : { top: 60, bottom: 400, left: 40, right: 40 },
    );
  }, [map, routeLine, driving]);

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
      {driving ? null : (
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
      )}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        <MapCanvas
          theme={theme}
          handlers={{
            onReady: (instance) => {
              setMap(instance);
              setStyleVersion((v) => v + 1);
            },
            onContextMenu: (position, point) => setMenu({ position, point }),
            onEventClick: (id) => {
              setEventId(id);
              setMenu(null);
            },
            onMapClick: () => setMenu(null),
          }}
        />
        {driving ? (
          <NavigationOverlay
            route={driving}
            map={map}
            onPuck={setDrivePuck}
            onClose={() => {
              setDriving(null);
              map?.easeTo({ pitch: 0, bearing: 0, duration: 600 });
            }}
          />
        ) : (
          <>
            <MapPanel
              near={near}
              event={selectedEvent}
              onCloseEvent={() => setEventId(null)}
              locate={locateMe}
              onStart={setDriving}
            />
            <MapButtons
              showTraffic={showTraffic}
              onToggleTraffic={() => setShowTraffic(!showTraffic)}
              onLocate={() => void locateMe()}
            />
            {menu ? (
              <ContextMenu
                position={menu.position}
                point={menu.point}
                onClose={() => setMenu(null)}
              />
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
