import jsQR from "jsqr";

const MAX_SIDE = 4096;

/** Reads the first QR code in an image file or a pasted screenshot. Null when there is none. */
export async function decodeQrImage(image: Blob) {
  const bitmap = await createImageBitmap(image).catch(() => null);
  if (!bitmap) return null;
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return decodeQrPixels(context.getImageData(0, 0, width, height));
}

export function decodeQrPixels(pixels: ImageData) {
  return (
    jsQR(pixels.data, pixels.width, pixels.height, {
      inversionAttempts: "attemptBoth",
    })?.data ?? null
  );
}

export function imageFromClipboard(
  event: ClipboardEvent | React.ClipboardEvent,
) {
  for (const item of event.clipboardData?.items ?? []) {
    if (item.type.startsWith("image/")) return item.getAsFile();
  }
  return null;
}
