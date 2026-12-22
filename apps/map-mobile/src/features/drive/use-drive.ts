import type {
  LngLat,
  NavRoute,
  NavUpdate,
  ToEmbed,
  Tracker,
} from "@soroi/map-nav";
import { useEffect, useRef, useState } from "react";
import {
  createTracker,
  prepareRoute,
  rerouteText,
  updateTracker,
} from "@soroi/map-nav";
import { randomUUID } from "expo-crypto";
import * as Location from "expo-location";
import * as Speech from "expo-speech";
import { planRoutes, sendProbes } from "~/features/api/api";
import { getSettings } from "~/features/settings/settings";

const PROBE_EVERY_MS = 30_000;

function speak(text: string) {
  const { voice, lang } = getSettings();
  if (!voice) return;
  void Speech.stop();
  Speech.speak(text, { language: lang === "et" ? "et-EE" : "en-GB" });
}

export type DriveState = {
  update: NavUpdate | null;
  route: NavRoute;
  rerouting: boolean;
  gpsError: string | null;
  // The phone's own speed, when the GPS knows it.
  speedKmh: number | null;
};

/**
 * Turn-by-turn guidance on the phone's GPS: the shared tracker from @soroi/map-nav, voice
 * prompts, a new route after the driver leaves this one, and opt-in speed sharing.
 */
export function useDrive(
  start: NavRoute,
  send: (message: ToEmbed) => void,
): DriveState {
  const [route, setRoute] = useState(start);
  const [update, setUpdate] = useState<NavUpdate | null>(null);
  const [rerouting, setRerouting] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [speedKmh, setSpeedKmh] = useState<number | null>(null);
  const tracker = useRef<Tracker>(
    createTracker(prepareRoute(start), getSettings().lang),
  );
  const busy = useRef(false);
  const probes = useRef<{ lng: number; lat: number; time: number }[]>([]);
  const driveId = useRef(randomUUID());

  useEffect(() => {
    send({ type: "routes", routes: [route], selected: 0 });
  }, [route, send]);

  useEffect(() => {
    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    const reroute = async (position: LngLat, heading: number | null) => {
      if (busy.current) return;
      busy.current = true;
      setRerouting(true);
      speak(rerouteText(getSettings().lang));
      try {
        const destination = tracker.current.route.coordinates.at(-1)!;
        const [next] = await planRoutes(
          [position, destination],
          tracker.current.route.mode,
          {
            heading: heading ?? undefined,
            alternatives: false,
          },
        );
        if (next && !cancelled) {
          tracker.current = createTracker(
            prepareRoute(next),
            getSettings().lang,
          );
          setRoute(next);
        }
      } catch {
        // No network: keep the old route and try again on the next fix.
      } finally {
        busy.current = false;
        setRerouting(false);
      }
    };

    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") {
        setGpsError("Map needs your location to guide you.");
        return;
      }
      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,
          distanceInterval: 2,
        },
        (location) => {
          const position: LngLat = [
            location.coords.longitude,
            location.coords.latitude,
          ];
          const heading =
            location.coords.heading !== null && location.coords.heading >= 0
              ? location.coords.heading
              : null;
          tracker.current.lang = getSettings().lang;
          const state = updateTracker(tracker.current, {
            position,
            heading,
            speed: location.coords.speed,
            accuracy: location.coords.accuracy,
            time: location.timestamp,
          });
          setUpdate(state);
          setSpeedKmh(
            location.coords.speed !== null && location.coords.speed >= 0
              ? location.coords.speed * 3.6
              : null,
          );
          send({
            type: "position",
            position: state.offRoute ? position : state.snapped,
            heading: heading ?? state.heading,
            follow: true,
          });
          if (state.prompt) speak(state.prompt);
          if (state.reroute && !state.arrived) void reroute(position, heading);

          if (getSettings().shareSpeed && start.mode === "car") {
            probes.current.push({
              lng: position[0],
              lat: position[1],
              time: location.timestamp,
            });
            const first = probes.current[0]!;
            if (location.timestamp - first.time >= PROBE_EVERY_MS) {
              void sendProbes(
                driveId.current,
                probes.current.splice(0, 120),
              ).catch(() => undefined);
            }
          }
        },
      );
      if (cancelled) subscription.remove();
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
      void Speech.stop();
    };
  }, [send]);

  return { update, route, rerouting, gpsError, speedKmh };
}
