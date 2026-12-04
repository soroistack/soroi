import { open } from "node:fs/promises";
import { resolve } from "node:path";
import type { RangeResponse, Source } from "pmtiles";
import { PMTiles } from "pmtiles";
import { env } from "~/platform/env";

// Reads byte ranges of the local PMTiles file. One open handle for the whole process.
function fileSource(path: string): Source {
  let handle: ReturnType<typeof open> | null = null;
  return {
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

export function tilesArchive() {
  archive ??= new PMTiles(fileSource(resolve(env.MAP_DATA_DIR, env.MAP_TILES)));
  return archive;
}

/** Forgets the open file, so the next request opens a newly built one. */
export function resetTilesArchive() {
  archive = null;
}

export function dataPath(...parts: string[]) {
  return resolve(env.MAP_DATA_DIR, ...parts);
}
