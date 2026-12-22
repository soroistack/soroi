export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_MB = 8;
// Photos travel as data URIs, which are a third longer than the photo.
export const MAX_PHOTO_TEXT =
  Math.ceil((MAX_PHOTO_MB * 1024 * 1024 * 4) / 3) + 100;
