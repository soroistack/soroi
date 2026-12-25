// What a grid, the viewer and the map need of one photo or video. Safe for UI code.
export type MediaItem = {
  id: string;
  kind: "photo" | "video";
  width: number;
  height: number;
  durationMs: number | null;
  // Wall-clock time where it was taken, "YYYY-MM-DD HH:mm:ss".
  takenAt: string;
  favorite: boolean;
  hasThumb: boolean;
  fileName: string;
  place: string | null;
};

export type MediaVariant = "thumb" | "preview" | "original" | "download";

// A public album link passes its token, so its photos show without a session.
export function mediaUrl(
  id: string,
  variant: MediaVariant,
  shareToken?: string,
) {
  // The demo photos of the landing page have the path of their file as id.
  if (id.startsWith("/")) return id;
  const query = shareToken ? `?s=${encodeURIComponent(shareToken)}` : "";
  return `/media/${id}/${variant}${query}`;
}

// Very wide or tall pictures would take a whole row or a sliver of one.
export function tileRatio(item: Pick<MediaItem, "width" | "height">) {
  if (!item.width || !item.height) return 1;
  return Math.min(Math.max(item.width / item.height, 0.6), 2.4);
}

export function durationLabel(ms: number) {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
