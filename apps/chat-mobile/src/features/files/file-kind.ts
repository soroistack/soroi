export const MAX_FILE_SIZE = 50 * 1024 * 1024;
export const MAX_FILES = 10;

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

/** The image types the server shows inline. It checks the bytes, so the type is right. */
export function isImageType(type: string) {
  return IMAGE_TYPES.includes(type);
}

export function fileSizeLabel(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}
