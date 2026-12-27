import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  s3Store,
  SizeMismatchError,
} from "~/features/storage/server/blob-store";

// A bucket that answers like S3. It keeps a file only when the whole body came.
const stored = new Map<string, Buffer>();
let cut = 0;
const bucket = createServer((request, response) => {
  const key = request.url!;
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("close", () => {
    if (!request.complete) cut += 1;
  });
  request.on("end", () => {
    if (request.method === "PUT") stored.set(key, Buffer.concat(chunks));
    if (request.method === "DELETE") stored.delete(key);
    const range = /bytes=(\d+)-(\d+)/.exec(request.headers.range ?? "");
    const file = stored.get(key);
    if (request.method !== "GET") return response.end();
    if (!file) return response.writeHead(404).end("NoSuchKey");
    if (!range) return response.end(file);
    response
      .writeHead(206)
      .end(file.subarray(Number(range[1]), Number(range[2]) + 1));
  });
});

const store = () =>
  s3Store(
    {
      endpoint: `http://127.0.0.1:${(bucket.address() as AddressInfo).port}`,
      region: "hel1",
      bucket: "files",
      accessKeyId: "key",
      secretAccessKey: "secret",
      uriStyle: "path",
    },
    "apps/files/",
  );

beforeAll(() => new Promise<void>((done) => bucket.listen(0, done)));
afterAll(() => {
  bucket.closeAllConnections();
  bucket.close();
});

const body = (text: string) => new Response(text).body!;

describe("the bucket store", () => {
  it("stores, reads a range of and removes a file", async () => {
    await store().put("w/one", body("hello bucket"), 12);
    expect([...stored.keys()]).toEqual(["/files/apps/files/w/one"]);
    const part = await store().get("w/one", { start: 6, end: 11 });
    expect(await new Response(part).text()).toBe("bucket");
    await store().remove("w/one");
    expect(stored.size).toBe(0);
  });

  it("ends the bucket request when an upload stops or has the wrong length", async () => {
    const stopped = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("half"));
        setTimeout(() => controller.error(new Error("aborted")), 50);
      },
    });
    await expect(store().put("w/two", stopped, 100)).rejects.toThrow("aborted");
    await expect(store().put("w/three", body("short"), 100)).rejects.toThrow(
      SizeMismatchError,
    );
    await expect.poll(() => cut).toBe(2);
    expect(stored.size).toBe(0);
  });
});
