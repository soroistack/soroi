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

type Archive = {
  archive: PMTiles | null;
  source: ReturnType<typeof fileSource> | null;
  builtAt: number;
  checkedAt: number;
};

// One open archive per file: the region tiles and the world tiles.
const archives = new Map<string, Archive>();

// A rebuild renames a new file into place. Checks for it at most every 10 s, then reopens.
function fileChanged(state: Archive, path: string) {
  const now = Date.now();
  if (now - state.checkedAt < 10_000) return false;
  state.checkedAt = now;
  const mtime = statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
  if (mtime === state.builtAt) return false;
  state.builtAt = mtime;
  return true;
}

export function tilesArchive(file: string) {
  const path = resolve(env.MAP_DATA_DIR, file);
  let state = archives.get(path);
  if (!state) {
    state = { archive: null, source: null, builtAt: 0, checkedAt: 0 };
    archives.set(path, state);
  }
  if (fileChanged(state, path)) resetTilesArchive(file);
  state.archive ??= new PMTiles((state.source = fileSource(path)));
  return state.archive;
}

/** Forgets the open file, so the next request opens a newly built one. */
export function resetTilesArchive(file: string) {
  const state = archives.get(resolve(env.MAP_DATA_DIR, file));
  if (!state) return;
  state.source?.close();
  state.source = null;
  state.archive = null;
}

export function dataPath(...parts: string[]) {
  return resolve(env.MAP_DATA_DIR, ...parts);
}
