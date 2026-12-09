import type { EmojiView } from "~/features/emojis/server/service";

// Sends one image as the raw request body, like chat files.
export async function uploadEmoji(name: string, file: Blob) {
  const response = await fetch("/api/emojis", {
    method: "POST",
    headers: {
      "x-emoji-name": encodeURIComponent(name),
      "content-type": file.type || "application/octet-stream",
    },
    body: file,
  });
  const data = (await response.json().catch(() => null)) as
    | (EmojiView & { message?: string })
    | null;
  if (!response.ok || !data)
    throw new Error(data?.message ?? `:${name}: did not upload.`);
  return data;
}
