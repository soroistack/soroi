// Images show in the text. Every other file is a download link, also SVG: it can carry scripts.
export const IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const FILE_TOO_BIG = "Files can be up to 10 MB.";

/** Where a stored file is. An image has no name, because the text shows the image itself. */
export interface StoredFile {
  url: string;
  name: string | null;
}
