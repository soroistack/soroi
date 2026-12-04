import type { LngLat, TravelMode } from "@soroi/map-nav";
import { z } from "zod/v4";

// The page state lives in the URL, so every view can be shared and reloaded.
// A stop is a place id ("n123", "w45") or coordinates ("24.75,59.43").
export const mapSearchSchema = z.object({
  q: z.string().optional(),
  place: z.string().optional(),
  dir: z.string().optional(),
  mode: z.enum(["car", "bike", "foot"]).optional(),
  r: z.coerce.number().int().min(0).max(5).optional(),
});

export type MapSearch = z.infer<typeof mapSearchSchema>;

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
