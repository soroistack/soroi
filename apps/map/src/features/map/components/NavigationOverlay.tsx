import type { Lang, LngLat, NavRoute, NavUpdate } from "@soroi/map-nav";
import type { Map as MapLibreMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import {
  createTracker,
  formatDistance,
  formatDuration,
  maneuverText,
  prepareRoute,
  simulateDrive,
  updateTracker,
} from "@soroi/map-nav";
import { cn } from "@soroi/ui";
import { Camera, Volume2, VolumeX, X } from "lucide-react";
import { ManeuverIcon } from "~/features/map/components/ManeuverIcon";

const SPEEDS = [1, 4, 12];

function speak(text: string, lang: Lang) {
  if (!("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang === "et" ? "et-EE" : "en-GB";
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

// Plays the route as a drive on the map: the same tracker, prompts and banner as the
// phone app, fed by simulated GPS fixes.
export function NavigationOverlay({
  route,
  map,
  onPuck,
  onClose,
}: {
  route: NavRoute;
  map: MapLibreMap | null;
  onPuck: (position: LngLat | null) => void;
  onClose: () => void;
}) {
  const [lang, setLang] = useState<Lang>("et");
  const [voice, setVoice] = useState(true);
  const [speedUp, setSpeedUp] = useState(4);
  const [update, setUpdate] = useState<NavUpdate | null>(null);
  // The drive reads these on every tick, so a change does not restart it.
  const settings = useRef({ lang, voice, speedUp });
  settings.current = { lang, voice, speedUp };

  useEffect(() => {
    const tracker = createTracker(prepareRoute(route), settings.current.lang);
    const fixes = simulateDrive(tracker.route, {
      speedUp: () => settings.current.speedUp,
      start: Date.now(),
    });
    const timer = setInterval(() => {
      const next = fixes.next();
      if (next.done) return clearInterval(timer);
      tracker.lang = settings.current.lang;
      const state = updateTracker(tracker, next.value);
      setUpdate(state);
      onPuck(state.snapped);
      if (state.prompt && settings.current.voice)
        speak(state.prompt, settings.current.lang);
      map?.easeTo({
        center: state.snapped,
        bearing: state.heading,
        pitch: 55,
        zoom: 17,
        duration: 950,
        easing: (t) => t,
      });
    }, 1000);
    return () => {
      clearInterval(timer);
      window.speechSynthesis?.cancel();
    };
  }, [route, map, onPuck]);

  useEffect(() => () => onPuck(null), [onPuck]);

  const next = update?.next;
  const arrival = update
    ? new Date(Date.now() + update.remainingDuration * 1000)
    : null;

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center p-3">
        <div className="pointer-events-auto flex w-full max-w-xl items-center gap-4 rounded-2xl bg-emerald-700 px-5 py-4 text-white shadow-2xl">
          {next ? (
            <ManeuverIcon type={next.type} className="size-10 shrink-0" />
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-3xl leading-none font-semibold tabular-nums">
              {update ? formatDistance(update.distanceToNext, lang) : "…"}
            </p>
            <p className="mt-1.5 truncate text-lg">
              {next ? maneuverText(next, lang) : "Starting"}
            </p>
          </div>
          {update?.after ? (
            <div className="flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-900/60 px-2.5 py-1.5 text-sm">
              {lang === "et" ? "siis" : "then"}
              <ManeuverIcon type={update.after.type} className="size-5" />
            </div>
          ) : null}
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-3">
        <div className="border-line bg-surface pointer-events-auto flex w-full max-w-xl items-center gap-4 rounded-2xl border px-5 py-3 shadow-2xl">
          {update?.speedLimit ? (
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full border-4 border-red-600 bg-white text-base font-bold text-black tabular-nums">
              {update.speedLimit}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-fg text-xl font-semibold tabular-nums">
              {arrival
                ? arrival.toLocaleTimeString(
                    lang === "et" ? "et-EE" : "en-GB",
                    { hour: "2-digit", minute: "2-digit" },
                  )
                : "…"}
            </p>
            <p className="text-fg-muted text-sm tabular-nums">
              {update
                ? update.arrived
                  ? lang === "et"
                    ? "Oled kohal"
                    : "You have arrived"
                  : `${formatDuration(update.remainingDuration, lang)} · ${formatDistance(update.remainingDistance, lang)}`
                : ""}
            </p>
          </div>
          {update?.camera ? (
            <span className="bg-raised text-fg flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm tabular-nums">
              <Camera className="size-4" />
              {formatDistance(update.camera.distance, lang)}
            </span>
          ) : null}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setLang(lang === "et" ? "en" : "et")}
              className="text-fg-muted hover:bg-raised h-9 cursor-pointer rounded-lg px-2 text-xs font-semibold uppercase"
            >
              {lang}
            </button>
            <button
              type="button"
              title={voice ? "Mute" : "Unmute"}
              onClick={() => setVoice(!voice)}
              className="text-fg-muted hover:bg-raised flex size-9 cursor-pointer items-center justify-center rounded-lg"
            >
              {voice ? (
                <Volume2 className="size-4" />
              ) : (
                <VolumeX className="size-4" />
              )}
            </button>
            {SPEEDS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setSpeedUp(value)}
                className={cn(
                  "h-9 cursor-pointer rounded-lg px-2 text-xs font-semibold tabular-nums",
                  speedUp === value
                    ? "bg-raised text-fg"
                    : "text-fg-muted hover:bg-raised",
                )}
              >
                {value}×
              </button>
            ))}
            <button
              type="button"
              title="End preview"
              onClick={onClose}
              className="bg-danger/12 text-danger hover:bg-danger hover:text-canvas flex size-9 cursor-pointer items-center justify-center rounded-lg"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
