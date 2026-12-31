import type { Bus } from "~/features/traffic/bus";
import type { TrackSource } from "~/features/traffic/server/tracks";

// Real-time positions of Tallinn's public transport, open data, no key.
// Columns: type (1, 2 bus, 3 tram), line, lng × 1e6, lat × 1e6, -, heading, vehicle id, ...
const FEED = "https://transport.tallinn.ee/gps.txt";

export const BUS: TrackSource = { kind: "bus", speedFactor: 0.75 };

export function parseBusFeed(text: string): Bus[] {
  return text.split("\n").flatMap((row) => {
    const cols = row.split(",");
    if (cols.length < 7) return [];
    const lng = Number(cols[2]) / 1e6;
    const lat = Number(cols[3]) / 1e6;
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || lat < 57 || lat > 60)
      return [];
    const kind = cols[0] === "3" ? "tram" : "bus";
    return [
      {
        id: `${kind}:${cols[6]}`,
        kind,
        line: cols[1]!,
        position: [lng, lat],
        headingDegrees: Number(cols[5]) || 0,
      } satisfies Bus,
    ];
  });
}

export async function fetchBuses(): Promise<Bus[]> {
  const response = await fetch(FEED, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Tallinn GPS: ${response.status}`);
  return parseBusFeed(await response.text());
}
