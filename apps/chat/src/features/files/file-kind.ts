export const MAX_FILE_SIZE = 50 * 1024 * 1024;

export const IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
] as const;

export function isImageType(type: string) {
  return (IMAGE_TYPES as readonly string[]).includes(type);
}

/** The image type the first bytes show, or null. The browser's type is not trusted for inline images. */
export function sniffImageType(head: Uint8Array): string | null {
  const starts = (...bytes: number[]) =>
    bytes.every((byte, i) => head[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
    return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    head[8] === 0x57 &&
    head[9] === 0x45 &&
    head[10] === 0x42 &&
    head[11] === 0x50
  )
    return "image/webp";
  return null;
}

export function fileSizeLabel(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

// No file name in the path: the dev server treats paths with an extension as static files.
// The download keeps its name from Content-Disposition.
export function fileUrl(file: { id: string }) {
  return `/api/files/${file.id}`;
}
