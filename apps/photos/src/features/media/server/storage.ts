import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "~/platform/env";

// Files live on disk under MEDIA_DIR: the original as uploaded, plus WebP copies for the grid and the viewer.
// One folder per media id keeps a delete to one call.
const root = () => resolve(env.MEDIA_DIR);

export function mediaFolder(id: string) {
  return join(root(), id.slice(0, 2), id);
}

export function originalPath(id: string) {
  return join(mediaFolder(id), "original");
}

export function thumbPath(id: string) {
  return join(mediaFolder(id), "thumb.webp");
}

export function previewPath(id: string) {
  return join(mediaFolder(id), "preview.webp");
}

export function uploadsFolder() {
  return join(root(), "uploads");
}

export async function ensureFolder(path: string) {
  await mkdir(path, { recursive: true });
}

export async function removeMediaFiles(id: string) {
  await rm(mediaFolder(id), { recursive: true, force: true });
}
