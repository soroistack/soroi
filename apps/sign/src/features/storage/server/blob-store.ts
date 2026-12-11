import { createReadStream } from "node:fs";
import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { dirname, join, resolve } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { S3Config } from "~/features/storage/server/sigv4";
import { signObjectRequest } from "~/features/storage/server/sigv4";
import { env } from "~/platform/env";

export type ByteRange = { start: number; end: number };

export interface BlobStore {
  /** Stores exactly `size` bytes. Fails, and keeps nothing, when the body has another length. */
  put(
    key: string,
    body: ReadableStream<Uint8Array>,
    size: number,
  ): Promise<void>;
  get(key: string, range?: ByteRange): Promise<ReadableStream<Uint8Array>>;
  remove(key: string): Promise<void>;
}

export class SizeMismatchError extends Error {}

// Counts the bytes and stops the stream at the first byte past `size`.
function meter(size: number) {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      seen += chunk.length;
      if (seen > size) return done(new SizeMismatchError());
      done(null, chunk);
    },
    flush(done) {
      done(seen === size ? null : new SizeMismatchError());
    },
  });
}

function nodeStream(body: ReadableStream<Uint8Array>) {
  return Readable.fromWeb(body as import("node:stream/web").ReadableStream);
}

export function diskStore(root: string): BlobStore {
  const pathOf = (key: string) => join(resolve(root), key);
  return {
    async put(key, body, size) {
      const target = pathOf(key);
      const temp = `${target}.part`;
      await mkdir(dirname(target), { recursive: true });
      try {
        await pipeline(nodeStream(body), meter(size), createWriteStream(temp));
        await rename(temp, target);
      } catch (error) {
        await rm(temp, { force: true });
        throw error;
      }
    },
    async get(key, range) {
      const path = pathOf(key);
      await stat(path);
      const stream = createReadStream(
        path,
        range ? { start: range.start, end: range.end } : {},
      );
      return Readable.toWeb(stream) as ReadableStream<Uint8Array>;
    },
    async remove(key) {
      await rm(pathOf(key), { force: true });
    },
  };
}

function send(
  url: string,
  method: string,
  headers: Record<string, string>,
  body?: Readable,
) {
  const request = url.startsWith("https:") ? httpsRequest : httpRequest;
  return new Promise<import("node:http").IncomingMessage>((done, fail) => {
    const req = request(url, { method, headers }, done);
    req.on("error", fail);
    if (body) {
      body.on("error", (error) => req.destroy(error));
      body.pipe(req);
    } else req.end();
  });
}

async function failure(response: import("node:http").IncomingMessage) {
  let text = "";
  for await (const chunk of response) text += String(chunk);
  return new Error(
    `Object storage answered ${response.statusCode}: ${text.slice(0, 300)}`,
  );
}

export function s3Store(config: S3Config, prefix: string): BlobStore {
  const full = (key: string) => `${prefix}${key}`;
  return {
    async put(key, body, size) {
      const signed = signObjectRequest(config, {
        method: "PUT",
        key: full(key),
        headers: {
          "content-length": String(size),
          "content-type": "application/octet-stream",
        },
      });
      const counted = nodeStream(body).pipe(meter(size));
      const response = await send(signed.url, "PUT", signed.headers, counted);
      if (response.statusCode !== 200) throw await failure(response);
      response.resume();
    },
    async get(key, range) {
      const signed = signObjectRequest(config, {
        method: "GET",
        key: full(key),
        headers: range ? { range: `bytes=${range.start}-${range.end}` } : {},
      });
      const response = await send(signed.url, "GET", signed.headers);
      if (response.statusCode !== 200 && response.statusCode !== 206)
        throw await failure(response);
      return Readable.toWeb(response) as ReadableStream<Uint8Array>;
    },
    async remove(key) {
      const signed = signObjectRequest(config, {
        method: "DELETE",
        key: full(key),
      });
      const response = await send(signed.url, "DELETE", signed.headers);
      if (response.statusCode !== 204 && response.statusCode !== 200)
        throw await failure(response);
      response.resume();
    },
  };
}

let store: BlobStore | null = null;

// A bucket when Soroi Deploy attached one, else the disk.
export function blobStore() {
  if (store) return store;
  const { S3_BUCKET, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } =
    env;
  store =
    S3_BUCKET && S3_ENDPOINT && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY
      ? s3Store(
          {
            endpoint: S3_ENDPOINT,
            region: env.S3_REGION,
            bucket: S3_BUCKET,
            accessKeyId: S3_ACCESS_KEY_ID,
            secretAccessKey: S3_SECRET_ACCESS_KEY,
            uriStyle: env.S3_URI_STYLE,
          },
          env.S3_PREFIX,
        )
      : diskStore(env.FILES_DIR);
  return store;
}

/** The whole blob in memory. Sign keeps files small (SIGN_MAX_FILE_MB). */
export async function readBlob(key: string) {
  const stream = await blobStore().get(key);
  return Buffer.from(await new Response(stream).arrayBuffer());
}

export async function writeBlob(key: string, bytes: Uint8Array) {
  const body = new Response(new Uint8Array(bytes)).body!;
  await blobStore().put(key, body, bytes.byteLength);
}
