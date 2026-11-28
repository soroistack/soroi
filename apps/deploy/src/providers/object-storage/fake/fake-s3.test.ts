import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createObjectStorage } from "~/providers/object-storage/app-storage";
import {
  createFakeS3,
  FAKE_S3_ACCESS_KEY,
  FAKE_S3_SECRET_KEY,
} from "~/providers/object-storage/fake/fake-s3";
import { createS3Client, parseBucketList } from "~/providers/object-storage/s3";

describe("app storage against the fake Object Storage", () => {
  const fake = createFakeS3({ takenNames: ["someone-elses"] });
  const server = createServer(fake.listener);
  let endpoint = "";

  beforeAll(async () => {
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  function storage(secretKey = FAKE_S3_SECRET_KEY) {
    return createObjectStorage({
      accessKey: FAKE_S3_ACCESS_KEY,
      secretKey,
      devEndpoint: endpoint,
    });
  }

  it("creates, lists per location, refuses taken names, and deletes only empty buckets", async () => {
    const s3 = storage();
    expect(await s3.createBucket("acme-files", "nbg1")).toEqual({ ok: true });
    expect(await s3.createBucket("acme-files", "nbg1")).toEqual({
      ok: false,
      reason: "owned",
    });
    expect(await s3.createBucket("someone-elses", "fsn1")).toEqual({
      ok: false,
      reason: "taken",
    });
    expect(await s3.listBuckets("nbg1")).toEqual(["acme-files"]);
    expect(await s3.listBuckets("fsn1")).toEqual([]);

    expect(await s3.hasObjects("acme-files", "nbg1")).toBe(false);
    expect(await s3.hasObjects("acme-files", "hel1")).toBeNull();
    fake.putObject("acme-files", "apps/shop/logo.png");
    expect(await s3.hasObjects("acme-files", "nbg1")).toBe(true);
    expect(await s3.deleteBucket("acme-files", "nbg1")).toEqual({
      ok: false,
      reason: "not_empty",
    });

    const client = createS3Client({
      endpoint,
      region: "nbg1",
      accessKey: FAKE_S3_ACCESS_KEY,
      secretKey: FAKE_S3_SECRET_KEY,
      uriStyle: "path",
    });
    await client.deleteObject("acme-files", "apps/shop/logo.png");
    expect(await s3.deleteBucket("acme-files", "nbg1")).toEqual({ ok: true });
    expect(await s3.deleteBucket("acme-files", "nbg1")).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("rejects a wrong secret key", async () => {
    await expect(storage("wrong").listBuckets("fsn1")).rejects.toThrow(
      /403 \(SignatureDoesNotMatch\)/,
    );
  });
});

describe("parseBucketList", () => {
  it("reads names and decodes entities", () => {
    expect(
      parseBucketList(
        "<ListAllMyBucketsResult><Buckets><Bucket><Name>a&amp;b</Name><CreationDate>2026-01-01T00:00:00Z</CreationDate></Bucket><Bucket><Name>c</Name></Bucket></Buckets></ListAllMyBucketsResult>",
      ),
    ).toEqual([
      { name: "a&b", createdAt: "2026-01-01T00:00:00Z" },
      { name: "c", createdAt: null },
    ]);
  });
});
