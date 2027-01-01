import type { LngLat, TravelMode } from "@soroi/map-nav";
import { z } from "zod/v4";

// The page state lives in the URL, so every view can be shared and reloaded.
// A stop is a place id ("n123", "w45") or coordinates ("24.75,59.43").
export const mapSearchSchema = z.object({
  q: z.string().optional(),
  place: z.string().optional(),
  dir: z.string().optional(),
  mode: z.enum(["car", "transit", "bike", "foot"]).optional(),
  r: z.coerce.number().int().min(0).max(5).optional(),
  // Trip time: leave at or arrive by `at`, a local "2026-12-05T08:30". Without it, now.
  when: z.enum(["depart", "arrive"]).optional(),
  at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .optional(),
  // Car trips that end at a parking lot near the destination. `lot` is the chosen one.
  park: z.coerce.boolean().optional(),
  lot: z.string().max(30).optional(),
});

export type MapSearch = z.infer<typeof mapSearchSchema>;
export type DirectionsMode = NonNullable<MapSearch["mode"]>;

export type SearchState = {
  search: MapSearch;
  setSearch: (next: MapSearch, options?: { replace?: boolean }) => void;
};

export function pointRef([lng, lat]: LngLat): string {
  return `${lng.toFixed(6)},${lat.toFixed(6)}`;
}

export function parsePointRef(ref: string): LngLat | null {
  const [lng, lat] = ref.split(",").map(Number);
  return ref.includes(",") && Number.isFinite(lng) && Number.isFinite(lat)
    ? [lng!, lat!]
    : null;
}

export function splitStops(dir: string | undefined): string[] {
  return (dir ?? "").split("~");
}

export function joinStops(stops: string[]): string {
  return stops.join("~");
}

export function directionsUrl(
  base: string,
  points: LngLat[],
  mode: TravelMode,
): string {
  const params = new URLSearchParams({
    dir: joinStops(points.map(pointRef)),
    mode,
  });
  return `${base}/?${params}`;
}

/** The next quarter hour as a local "2026-12-05T08:30", for a new trip time. */
export function nextQuarterHour(now = new Date()): string {
  const next = new Date(now);
  next.setSeconds(0, 0);
  next.setMinutes(Math.ceil((now.getMinutes() + 1) / 15) * 15);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T${pad(next.getHours())}:${pad(next.getMinutes())}`;
}

/** 24-hour clock time of a moment, to the nearest minute, like "08:30". */
export function clockTime(ms: number): string {
  return new Date(Math.round(ms / 60_000) * 60_000).toLocaleTimeString(
    "en-GB",
    {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    },
  );
}
