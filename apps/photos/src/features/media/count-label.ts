import type { MediaItem } from "~/features/media/media-item";

const number = new Intl.NumberFormat("en");

export function countLabel(items: MediaItem[]) {
  const videos = items.filter((item) => item.kind === "video").length;
  const photos = items.length - videos;
  const parts = [
    photos
      ? `${number.format(photos)} ${photos === 1 ? "photo" : "photos"}`
      : null,
    videos
      ? `${number.format(videos)} ${videos === 1 ? "video" : "videos"}`
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" and ") : "Nothing yet";
}
