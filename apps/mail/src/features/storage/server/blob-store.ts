import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { dirname, join, resolve } from "node:path";
import type { Stored } from "@soroi/encryption";
import type { IncomingMessage } from "node:http";
import type { S3Config } from "~/features/storage/server/sigv4";
import { openBytes, sealBytes } from "@soroi/encryption";
import { signObjectRequest } from "~/features/storage/server/sigv4";
import { keys } from "~/platform/encryption";
import { env } from "~/platform/env";

// Raw messages, draft attachments and parts of uploads. A mail is at most a few dozen MB,
// so files are whole buffers: the seal needs the last byte before the first one is safe to use.
export interface BlobStore {
  put(key: string, bytes: Buffer): Promise<void>;
  /** Null when there is no such file. */
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

export function diskStore(root: string): BlobStore {
  const pathOf = (key: string) => join(resolve(root), key);
  return {
    async put(key, bytes) {
      const target = pathOf(key);
      const temp = `${target}.${randomUUID()}.part`;
      await mkdir(dirname(target), { recursive: true });
      try {
        await writeFile(temp, bytes);
        await rename(temp, target);
      } catch (error) {
        await rm(temp, { force: true });
        throw error;
      }
    },
    async get(key) {
      try {
        return await readFile(pathOf(key));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    async remove(key) {
      await rm(pathOf(key), { force: true });
    },
  };
}

export function s3Store(config: S3Config, prefix: string): BlobStore {
  async function call(
    method: "PUT" | "GET" | "DELETE",
    key: string,
    body?: Buffer,
  ) {
    const signed = signObjectRequest(config, {
      method,
      key: `${prefix}${key}`,
      headers: body ? { "content-length": String(body.length) } : {},
    });
    const request = signed.url.startsWith("https:")
      ? httpsRequest
      : httpRequest;
    const response = await new Promise<IncomingMessage>((done, fail) => {
      request(signed.url, { method, headers: signed.headers }, done)
        .on("error", fail)
        .end(body);
    });
    const chunks: Buffer[] = [];
    for await (const chunk of response) chunks.push(chunk as Buffer);
    return { status: response.statusCode ?? 0, body: Buffer.concat(chunks) };
  }
  const failure = (answer: { status: number; body: Buffer }) =>
    new Error(
      `Object storage answered ${answer.status}: ${answer.body.toString().slice(0, 300)}`,
    );
  return {
    async put(key, bytes) {
      const answer = await call("PUT", key, bytes);
      if (answer.status !== 200) throw failure(answer);
    },
    async get(key) {
      const answer = await call("GET", key);
      if (answer.status === 404) return null;
      if (answer.status !== 200) throw failure(answer);
      return answer.body;
    },
    async remove(key) {
      const answer = await call("DELETE", key);
      if (answer.status !== 204 && answer.status !== 200) throw failure(answer);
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

// The key is part of the seal, so a file moved to another name does not open.
export const FILE_COLUMN = "mail.file";

export async function putSealed(key: string, bytes: Buffer) {
  const sealed = sealBytes(keys, FILE_COLUMN, key, bytes);
  await blobStore().put(key, sealed as unknown as Buffer);
}

export async function getSealed(key: string) {
  const bytes = await blobStore().get(key);
  return (
    bytes &&
    openBytes(keys, FILE_COLUMN, key, bytes as unknown as Stored<Buffer>)
  );
}
