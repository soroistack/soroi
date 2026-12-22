import { copyFromFiles } from "@soroi/ui";
import {
  IMAGE_TOO_BIG,
  IMAGE_TYPES,
  MAX_FILE_BYTES,
  WRONG_IMAGE_TYPE,
} from "~/features/files/file-limits";

export function isImage(file: File) {
  return IMAGE_TYPES.includes(file.type);
}

// Cells copied in a spreadsheet and text copied in Word also carry a picture of themselves. They
// paste as text. An image copied in a browser has HTML but no plain text.
export function pastedImages(data: DataTransfer | null) {
  if (data?.getData("text/html") && data.getData("text/plain")) return [];
  return Array.from(data?.files ?? []).filter(isImage);
}

/** Uploads one image to the active workspace and returns its URL. The error message is ready to show. */
export async function uploadImage(file: File) {
  if (!isImage(file)) throw new Error(WRONG_IMAGE_TYPE);
  if (file.size > MAX_FILE_BYTES) throw new Error(IMAGE_TOO_BIG);
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/files", { method: "POST", body });
  const result = (await response.json().catch(() => ({}))) as {
    url?: string;
    message?: string;
  };
  if (!response.ok || !result.url)
    throw new Error(result.message ?? "The upload failed. Try again.");
  return result.url;
}

/** Copies one image from Soroi Files to the active workspace and returns its URL. */
export async function copyImage(fileId: string) {
  return (await copyFromFiles<{ url: string }>({ fileId })).url;
}
