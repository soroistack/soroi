import type { FromEmbed, LngLat, NavRoute, TravelMode } from "@soroi/map-nav";
import type { ParkingLot, Place } from "~/features/api/api";
import { useCallback, useEffect, useState } from "react";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parkingNear, planRoutes, reversePlace } from "~/features/api/api";
import { DriveView } from "~/features/drive/components/DriveView";
import { MapFabs } from "~/features/home/components/MapFabs";
import { PlaceSheet } from "~/features/home/components/PlaceSheet";
import { RouteSheet } from "~/features/home/components/RouteSheet";
import { SearchBar } from "~/features/home/components/SearchBar";
import { setLastPosition } from "~/features/home/last-position";
import { onPlacePicked } from "~/features/home/picked-place";
import { MapView } from "~/features/map/components/MapView";
import { useMapBridge } from "~/features/map/use-map-bridge";
import { useSettings } from "~/features/settings/settings";

type Screen =
  | { kind: "browse" }
  | { kind: "place"; place: Place }
  | { kind: "routes"; place: Place }
  | { kind: "drive"; route: NavRoute };

async function currentPosition(): Promise<LngLat | null> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") return null;
  const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
  const location =
    last ??
    (await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }));
  const position: LngLat = [
    location.coords.longitude,
    location.coords.latitude,
  ];
  setLastPosition(position);
  return position;
}

export function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [screen, setScreen] = useState<Screen>({ kind: "browse" });
  const [mode, setMode] = useState<TravelMode>("car");
  const [park, setPark] = useState(false);
  // Null while the lots near the destination load.
  const [lots, setLots] = useState<ParkingLot[] | null>(null);
  const [lotId, setLotId] = useState<string | null>(null);
  const [walk, setWalk] = useState<NavRoute | null>(null);
  const [routes, setRoutes] = useState<NavRoute[]>([]);
  const [selected, setSelected] = useState(0);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onEvent = useCallback((event: FromEmbed) => {
    if (event.type === "longpress") {
      void reversePlace(event.position).then((near) =>
        setScreen({
          kind: "place",
          place: {
            id: event.position.join(","),
            name:
              near?.kind === "address"
                ? near.address
                : (near?.name ?? "Dropped pin"),
            kind: "point",
            address: near?.address ?? "",
            area: near?.area ?? "",
            postal: near?.postal,
            position: event.position,
          },
        }),
      );
    }
  }, []);
  const { webRef, send, onMessage } = useMapBridge(onEvent);
  const { layers } = useSettings();

  useEffect(() => {
    send({ type: "layers", layers });
  }, [layers, send]);

  const showMe = useCallback(async () => {
    const here = await currentPosition();
    if (!here) return;
    send({ type: "position", position: here, heading: null, follow: false });
    send({ type: "fly", center: here, zoom: 15 });
  }, [send]);

  useEffect(() => {
    void showMe();
  }, [showMe]);

  useEffect(
    () =>
      onPlacePicked((place) => {
        setScreen({ kind: "place", place });
        send({ type: "fly", center: place.position, zoom: 16 });
      }),
    [send],
  );

  const destination = screen.kind === "routes" ? screen.place : null;
  const parking = park && mode === "car";
  const lot = parking
    ? (lots?.find((l) => l.id === lotId) ?? lots?.[0] ?? null)
    : null;

  // The map shows what the screen is about: a place, the route choices, or the drive.
  useEffect(() => {
    if (screen.kind === "place")
      send({
        type: "markers",
        markers: [{ role: "place", position: screen.place.position }],
      });
    if (screen.kind === "browse") {
      send({ type: "markers", markers: [] });
      send({ type: "routes", routes: [], selected: 0 });
      send({ type: "walk", line: null });
    }
    if (screen.kind === "routes")
      send({
        type: "markers",
        markers: [
          { role: "to", position: screen.place.position },
          ...(parking ? (lots ?? []) : []).slice(0, 3).map((l) => ({
            role: "parking" as const,
            position: l.position,
            selected: l.id === lot?.id,
          })),
        ],
      });
    if (screen.kind === "drive")
      send({
        type: "markers",
        markers: [{ role: "to", position: screen.route.coordinates.at(-1)! }],
      });
  }, [screen, send, parking, lots, lot]);

  useEffect(() => {
    setLots(null);
    setLotId(null);
    if (!destination || !park) return;
    let cancelled = false;
    parkingNear(destination.position)
      .then((found) => !cancelled && setLots(found))
      .catch(() => !cancelled && setLots([]));
    return () => {
      cancelled = true;
    };
  }, [destination, park]);

  useEffect(() => {
    if (!destination) return;
    if (parking && lots === null) return;
    let cancelled = false;
    setLoading(true);
    setRouteError(null);
    void (async () => {
      try {
        const here = await currentPosition();
        if (!here) throw new Error("Map needs your location to plan a route.");
        const target = lot?.position ?? destination.position;
        const [found, walked] = await Promise.all([
          planRoutes([here, target], mode),
          lot
            ? planRoutes([lot.position, destination.position], "foot", {
                alternatives: false,
              })
            : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setRoutes(found);
        setSelected(0);
        setWalk(walked[0] ?? null);
        if (!found.length) setRouteError("No route to this place.");
        send({ type: "routes", routes: found, selected: 0 });
        send({ type: "walk", line: walked[0]?.coordinates ?? null });
        if (found[0])
          send({
            type: "fit",
            line: [...found[0].coordinates, destination.position],
            bottom: 380,
          });
      } catch (error) {
        if (!cancelled)
          setRouteError(error instanceof Error ? error.message : "No route.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [destination, mode, parking, lots, lot, send]);

  return (
    <View style={styles.screen}>
      <MapView webRef={webRef} onMessage={onMessage} />
      {screen.kind === "drive" ? (
        <DriveView
          route={screen.route}
          send={send}
          onEnd={() => {
            setScreen({ kind: "browse" });
            void showMe();
          }}
        />
      ) : (
        <>
          <View style={[styles.top, { top: insets.top + 8 }]}>
            <SearchBar
              onPress={() => router.push("/search")}
              onSettings={() => router.push("/settings")}
            />
          </View>
          <View style={[styles.fabs, { top: insets.top + 76 }]}>
            <MapFabs onLocate={() => void showMe()} />
          </View>
          {screen.kind === "place" ? (
            <PlaceSheet
              place={screen.place}
              onDirections={() =>
                setScreen({ kind: "routes", place: screen.place })
              }
              onClose={() => setScreen({ kind: "browse" })}
            />
          ) : null}
          {screen.kind === "routes" ? (
            <RouteSheet
              destination={screen.place}
              mode={mode}
              onMode={setMode}
              routes={routes}
              selected={selected}
              onSelect={(index) => {
                setSelected(index);
                send({ type: "routes", routes, selected: index });
              }}
              loading={loading}
              error={routeError}
              parking={{
                on: park,
                onToggle: setPark,
                lots: lots ?? [],
                loading: parking && lots === null,
                chosen: lot,
                onChoose: (next) => setLotId(next.id),
                walk: lot ? walk : null,
              }}
              onStart={() =>
                routes[selected] &&
                setScreen({ kind: "drive", route: routes[selected] })
              }
              onClose={() => setScreen({ kind: "browse" })}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { position: "absolute", left: 12, right: 12 },
  fabs: { position: "absolute", right: 12 },
});
