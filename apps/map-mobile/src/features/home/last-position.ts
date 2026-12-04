import type { LngLat } from "@soroi/map-nav";

// The last known position, so search can rank places near the person first.
let last: LngLat | null = null;

export function setLastPosition(position: LngLat) {
  last = position;
}

export function lastPosition() {
  return last;
}
