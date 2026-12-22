// The shapes the Photos web API sends (apps/photos `media-item.ts`, `albums/server/service.ts`,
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

export type PlacedItem = MediaItem & { latitude: number; longitude: number };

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

export type AlbumCard = {
  id: string;
  title: string;
  count: number;
  coverId: string | null;
  role: "owner" | "view" | "add";
  sharedWith: number;
  hasLink: boolean;
  ownerName: string | null;
  firstDay: string | null;
  lastDay: string | null;
};

export type AlbumDetail = {
  id: string;
  title: string;
  role: "owner" | "view" | "add";
  canEdit: boolean;
  ownerName: string | null;
  items: MediaItem[];
};

export type PrivateStatus = { hasPassword: boolean; unlocked: boolean };

export type MediaVariant = "thumb" | "preview" | "original";
