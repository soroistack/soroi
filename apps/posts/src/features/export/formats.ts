// Export sizes. Instagram and Facebook use their feed and story sizes, Google Ads the
// responsive display images plus the two most common fixed banners.

export type Channel = "instagram" | "facebook" | "google";

export interface Format {
  id: string;
  channel: Channel;
  name: string;
  width: number;
  height: number;
}

export const CHANNELS: Record<Channel, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  google: "Google Ads",
};

export const FORMATS: Format[] = [
  {
    id: "instagram-square",
    channel: "instagram",
    name: "Post",
    width: 1080,
    height: 1080,
  },
  {
    id: "instagram-portrait",
    channel: "instagram",
    name: "Portrait post",
    width: 1080,
    height: 1350,
  },
  {
    id: "instagram-story",
    channel: "instagram",
    name: "Story and Reel",
    width: 1080,
    height: 1920,
  },
  {
    id: "facebook-feed",
    channel: "facebook",
    name: "Feed post",
    width: 1080,
    height: 1080,
  },
  {
    id: "facebook-link",
    channel: "facebook",
    name: "Link image",
    width: 1200,
    height: 630,
  },
  {
    id: "facebook-story",
    channel: "facebook",
    name: "Story",
    width: 1080,
    height: 1920,
  },
  {
    id: "google-landscape",
    channel: "google",
    name: "Landscape",
    width: 1200,
    height: 628,
  },
  {
    id: "google-square",
    channel: "google",
    name: "Square",
    width: 1200,
    height: 1200,
  },
  {
    id: "google-rectangle",
    channel: "google",
    name: "Medium rectangle",
    width: 300,
    height: 250,
  },
  {
    id: "google-leaderboard",
    channel: "google",
    name: "Leaderboard",
    width: 728,
    height: 90,
  },
];

export function formatById(id: string) {
  return FORMATS.find((format) => format.id === id) ?? FORMATS[0]!;
}

// Sizes like 1080x1080 serve two channels. Either gives the same hand edits.
export function formatFor(width: number, height: number) {
  return FORMATS.find(
    (format) => format.width === width && format.height === height,
  )?.id;
}

export type Shape = "banner" | "wide" | "square" | "tall";

// The renderer lays a design out by shape, so one spec fits a story and a leaderboard.
export function shapeOf(width: number, height: number): Shape {
  const ratio = width / height;
  if (ratio >= 3) return "banner";
  if (ratio >= 1.4) return "wide";
  if (ratio <= 0.7) return "tall";
  return "square";
}
