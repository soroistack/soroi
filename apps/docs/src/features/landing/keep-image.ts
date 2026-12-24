import { isImage } from "~/features/files/upload-image";

// The demos never send a visitor's image to the server. It gets an address that works in this tab only.
export async function keepImage(file: File) {
  if (!isImage(file)) throw new Error("This image cannot be shown.");
  return URL.createObjectURL(file);
}
