import type { AttachmentView } from "~/features/messages/server/service";

async function imageSize(file: File) {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

// Sends one file as the raw request body. The browser measures images, so the chat keeps their space before they load.
export async function uploadFile(channelId: string, file: File) {
  const size = await imageSize(file);
  const headers: Record<string, string> = {
    "x-file-name": encodeURIComponent(file.name || "file"),
    "x-channel-id": channelId,
    "content-type": file.type || "application/octet-stream",
  };
  if (size) {
    headers["x-width"] = String(size.width);
    headers["x-height"] = String(size.height);
  }
  const response = await fetch("/api/files", {
    method: "POST",
    headers,
    body: file,
  });
  const data = (await response.json().catch(() => null)) as
    | (AttachmentView & { message?: string })
    | null;
  if (!response.ok || !data)
    throw new Error(data?.message ?? `${file.name} did not upload.`);
  return data;
}
