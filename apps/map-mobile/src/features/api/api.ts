import type { LngLat, NavRoute, TravelMode } from "@soroi/map-nav";
import { getSettings } from "~/features/settings/settings";

// The Soroi Map server's public API. The same one the web map uses.

export type Place = {
  id: string;
  name: string;
  kind: string;
  address: string;
  area: string;
  postal?: string;
  position: LngLat;
  distance?: number;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getSettings().server}${path}`, init);
  const body = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };
  if (!response.ok)
    throw new Error(
      body.error ?? `The map server answered ${response.status}.`,
    );
  return body;
}

export async function searchPlaces(q: string, near?: LngLat): Promise<Place[]> {
  const params = new URLSearchParams({ q });
  if (near) params.set("near", near.join(","));
  return (await call<{ places: Place[] }>(`/api/search?${params}`)).places;
}

export async function reversePlace([lng, lat]: LngLat): Promise<Place | null> {
  return (
    await call<{ place: Place | null }>(`/api/reverse?lng=${lng}&lat=${lat}`)
  ).place;
}

export async function planRoutes(
  points: LngLat[],
  mode: TravelMode,
  options: { heading?: number; alternatives?: boolean } = {},
): Promise<NavRoute[]> {
  const body = {
    points,
    mode,
    heading: options.heading,
    alternatives: options.alternatives ?? true,
  };
  return (
    await call<{ routes: NavRoute[] }>("/api/route", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })
  ).routes;
}

/** A public parking lot near a destination. `distance` is straight-line metres to it. */
export type ParkingLot = {
  id: string;
  name: string;
  kind: string;
  fee: "yes" | "no" | "";
  capacity: number | null;
  customersOnly: boolean;
  position: LngLat;
  distance: number;
};

export async function parkingNear([lng, lat]: LngLat): Promise<ParkingLot[]> {
  return (
    await call<{ lots: ParkingLot[] }>(`/api/parking?lng=${lng}&lat=${lat}`)
  ).lots;
}

export async function sendProbes(
  drive: string,
  fixes: { lng: number; lat: number; time: number }[],
) {
  await fetch(`${getSettings().server}/api/probes`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ drive, fixes }),
  });
}

export function embedUrl(theme: "light" | "dark") {
  return `${getSettings().server}/embed?theme=${theme}`;
}
