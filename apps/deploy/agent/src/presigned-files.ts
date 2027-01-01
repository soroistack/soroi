import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, openAsBlob } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const TRANSFER_TIMEOUT_MS = 2 * 60 * 60_000;

export interface ByteRange {
  start: number;
  end: number;
}

// Object-locked buckets require Content-MD5 on every upload. The file is read twice, as a stream:
// once for the hash, once for the body. A multi-GB archive never sits in memory.
export async function putFile(url: string, path: string, range?: ByteRange) {
  const { start, end } = range ?? { start: 0, end: (await stat(path)).size };
  const sizeBytes = end - start;
  const hash = createHash("md5");
  await pipeline(createReadStream(path, { start, end: end - 1 }), hash);
  const md5 = hash.digest("base64");
  try {
    const response = await fetch(url, {
      method: "PUT",
      // A file-backed Blob: Bun streams it from disk.
      body: (await openAsBlob(path)).slice(start, end),
      headers: { "Content-MD5": md5, "Content-Length": String(sizeBytes) },
      signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return { status: response.status, sizeBytes };
  } catch {
    return { status: null, sizeBytes };
  }
}

export async function appendFromUrl(url: string, path: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TRANSFER_TIMEOUT_MS),
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error(`The download answered ${response.status}.`);
  }
  await pipeline(
    Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
    createWriteStream(path, { flags: "a", mode: 0o600 }),
  );
}
