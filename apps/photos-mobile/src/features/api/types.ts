// The shapes the Photos web API sends (apps/photos `media-item.ts` and
// `media/server/service.ts`). Keep them in step with the server.

export type MediaItem = {
  id: string;
  kind: "photo" | "video";
  width: number;
  height: number;
  durationMs: number | null;
  /** Wall-clock time where it was taken, "YYYY-MM-DD HH:mm:ss". */
  takenAt: string;
  favorite: boolean;
  hasThumb: boolean;
  fileName: string;
  place: string | null;
};

export type MediaDetail = Omit<MediaItem, "hasThumb"> & {
  mime: string;
  size: number;
  latitude: number | null;
  longitude: number | null;
  camera: string | null;
  description: string;
  labels: string[];
  deleted: boolean;
  locked: boolean;
  albums: { id: string; title: string }[];
  canEdit: boolean;
  ownerName: string | null;
};

export type MediaVariant = "thumb" | "preview" | "original";
