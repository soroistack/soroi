import type { MediaItem } from "~/features/api/types";

// The list the grid hands to the viewer, so a swipe goes to the next tile.
let current: MediaItem[] = [];

export function setViewerList(items: MediaItem[]) {
  current = items;
}

export function viewerList() {
  return current;
}
