// SVG is left out on purpose: it can carry scripts.
export const IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const WRONG_IMAGE_TYPE =
  "Only PNG, JPEG, GIF, WebP and AVIF images work.";
export const IMAGE_TOO_BIG = "The image is bigger than 10 MB.";
