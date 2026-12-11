import { IMAGE_TYPES, MAX_FILE_BYTES } from "~/features/files/file-limits";

export function isImage(file: File) {
  return IMAGE_TYPES.includes(file.type);
}

/** Uploads one image for a page and returns its URL. The error message is ready to show. */
export async function uploadImage(file: File, pageId: string) {
  if (!isImage(file)) {
    throw new Error("Only PNG, JPEG, GIF, WebP and AVIF images work.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("The image is bigger than 10 MB.");
  }
  const body = new FormData();
  body.set("file", file);
  body.set("pageId", pageId);
  const response = await fetch("/api/files", { method: "POST", body });
  const result = (await response.json().catch(() => ({}))) as {
    url?: string;
    message?: string;
  };
  if (!response.ok || !result.url) {
    throw new Error(result.message ?? "The upload failed. Try again.");
  }
  return result.url;
}
