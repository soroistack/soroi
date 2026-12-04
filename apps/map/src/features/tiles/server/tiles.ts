import { statSync } from "node:fs";
import { open } from "node:fs/promises";
import { resolve } from "node:path";
import type { RangeResponse, Source } from "pmtiles";
import { PMTiles } from "pmtiles";
import { env } from "~/platform/env";

// Reads byte ranges of the local PMTiles file. One open handle for the whole process.
function fileSource(path: string): Source & { close: () => void } {
  let handle: ReturnType<typeof open> | null = null;
  return {
    close: () => void handle?.then((file) => file.close()).catch(() => {}),
    getKey: () => path,
    async getBytes(offset: number, length: number): Promise<RangeResponse> {
      handle ??= open(path, "r");
      const file = await handle;
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await file.read(buffer, 0, length, offset);
      const data = buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + bytesRead,
      );
      return { data: data as ArrayBuffer };
    },
  };
}

let archive: PMTiles | null = null;
let source: ReturnType<typeof fileSource> | null = null;
let builtAt = 0;
let checkedAt = 0;

// A rebuild renames a new file into place. Checks for it at most every 10 s, then reopens.
function fileChanged(path: string) {
  const now = Date.now();
  if (now - checkedAt < 10_000) return false;
  checkedAt = now;
  const mtime = statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (mtime === builtAt) return false;
  builtAt = mtime;
  return true;
}

export function tilesArchive() {
  const path = resolve(env.MAP_DATA_DIR, env.MAP_TILES);
  if (fileChanged(path)) resetTilesArchive();
  if (!archive) {
    source = fileSource(path);
    archive = new PMTiles(source);
  }
  return archive;
}

/** Forgets the open file, so the next request opens a newly built one. */
export function resetTilesArchive() {
  source?.close();
  source = null;
  archive = null;
}

export function dataPath(...parts: string[]) {
  return resolve(env.MAP_DATA_DIR, ...parts);
}
