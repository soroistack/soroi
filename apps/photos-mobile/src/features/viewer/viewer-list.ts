import type { MediaItem } from "~/features/api/types";

// The list a grid hands to the viewer, so a swipe goes to the next tile of that grid.
// `locked` marks the Private collection: its files need the unlock header and are not cached.

type ViewerList = { items: MediaItem[]; locked: boolean };

let current: ViewerList = { items: [], locked: false };

export function setViewerList(items: MediaItem[], locked = false) {
  current = { items, locked };
}

export function viewerList() {
  return current;
}
