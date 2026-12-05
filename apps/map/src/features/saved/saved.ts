import type { LngLat } from "@soroi/map-nav";

export type SavedKind = "home" | "work";

/** Home or work, as the search panel and the place card show them. */
export type Saved = {
  kind: SavedKind;
  // A stop ref: a place id or coordinates.
  ref: string;
  name: string;
  position: LngLat;
};

export const SAVED_LABELS: Record<SavedKind, string> = {
  home: "Home",
  work: "Work",
};
