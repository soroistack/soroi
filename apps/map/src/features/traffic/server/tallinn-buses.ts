import type { LngLat } from "~/features/traffic/road-event";
import type { TrackSource } from "~/features/traffic/server/tracks";

// Real-time positions of Tallinn's public transport, open data, no key.
// Columns: type (1, 2 bus, 3 tram), line, lng × 1e6, lat × 1e6, -, heading, vehicle id, ...
const FEED = "https://transport.tallinn.ee/gps.txt";

export const BUS: TrackSource = { kind: "bus", speedFactor: 0.75 };

export type BusFix = { vehicle: string; position: LngLat };

export function parseBusFeed(text: string): BusFix[] {
  return text.split("\n").flatMap((row) => {
    const cols = row.split(",");
    // Trams run on their own tracks, so they say nothing about car traffic.
    if (cols.length < 7 || cols[0] === "3") return [];
    const lng = Number(cols[2]) / 1e6;
    const lat = Number(cols[3]) / 1e6;
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lat < 57 || lat > 60)
      return [];
    return [{ vehicle: `bus:${cols[6]}`, position: [lng, lat] as LngLat }];
  });
}

export async function fetchBuses(): Promise<BusFix[]> {
  const response = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Tallinn GPS: ${response.status}`);
  return parseBusFeed(await response.text());
}
