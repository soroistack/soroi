import type { LngLat } from "~/features/traffic/road-event";

// Tark Tee publishes its layers as public ArcGIS map services. No key is needed.
const BASE = "https://tarktee.ee/tarktee/rest/services";

export type ArcFeature = {
  geometry:
    | { type: "Point"; coordinates: LngLat }
    | { type: "LineString"; coordinates: LngLat[] }
    | { type: "MultiLineString"; coordinates: LngLat[][] }
    | null;
  properties: Record<string, string | number | null>;
};

export async function queryLayer(
  layer: string,
  where: string,
  fields = "*",
): Promise<ArcFeature[]> {
  const params = new URLSearchParams({
    where,
    outFields: fields,
    outSR: "4326",
    returnGeometry: "true",
    f: "geojson",
  });
  const response = await fetch(`${BASE}/${layer}/query?${params}`, {
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`Tark Tee ${layer}: ${response.status}`);
  const body = (await response.json()) as {
    features?: ArcFeature[];
    error?: unknown;
  };
  if (!body.features)
    throw new Error(`Tark Tee ${layer}: ${JSON.stringify(body.error)}`);
  return body.features;
}

export const ACTIVE_NOW =
  "date_from <= CURRENT_TIMESTAMP AND date_to >= CURRENT_TIMESTAMP";
