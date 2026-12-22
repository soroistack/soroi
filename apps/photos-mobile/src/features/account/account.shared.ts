export type Account = {
  base: string;
  token: string;
  email: string;
  workspace: string;
};

/** The Photos server. A dev build can point at a local server with EXPO_PUBLIC_PHOTOS_URL. */
export const PHOTOS_URL = (
  process.env.EXPO_PUBLIC_PHOTOS_URL ?? "https://photos.soroi.dev"
).replace(/\/+$/, "");
