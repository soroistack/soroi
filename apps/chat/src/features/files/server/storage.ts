import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "~/platform/env";

// Each file lives at FILES_DIR/<first two characters of its id>/<id>, as uploaded.
const root = () => resolve(env.FILES_DIR);

export function filePath(id: string) {
  return join(root(), id.slice(0, 2), id);
}

export async function ensureFileFolder(id: string) {
  await mkdir(join(root(), id.slice(0, 2)), { recursive: true });
}

export async function removeFiles(ids: string[]) {
  await Promise.all(ids.map((id) => rm(filePath(id), { force: true })));
}
