import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "~/platform/env";

// Files live on disk under MEDIA_DIR, never in Postgres. One folder per upload keeps a delete to one call.
const root = () => resolve(env.MEDIA_DIR);

export function mediaFolder(id: string) {
  return join(root(), id.slice(0, 2), id);
}

export function originalPath(id: string) {
  return join(mediaFolder(id), "original");
}

// The image as the feed shows it: WebP, at most 1600 px wide. Animated files stay animated.
export function displayPath(id: string) {
  return join(mediaFolder(id), "display.webp");
}

// The first frame of a video, shown until it plays.
export function posterPath(id: string) {
  return join(mediaFolder(id), "poster.webp");
}

export function linkImagePath(linkId: string) {
  return join(root(), "links", linkId.slice(0, 2), `${linkId}.webp`);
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
