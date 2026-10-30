import { describe, expect, it } from "vitest";
import { createS3Client, signRequest } from "~/providers/object-storage/s3";

const config = {
  endpoint: "https://fsn1.your-objectstorage.com",
  region: "fsn1",
  accessKey: "AKTEST",
  secretKey: "secret",
  uriStyle: "host" as const,
};

describe("signRequest", () => {
  const now = new Date("2026-10-30T12:00:00Z");

  it("builds host-style and path-style URLs with sorted, encoded queries", () => {
    const host = signRequest(config, {
      method: "GET",
      bucket: "orbit-backups",
      query: { prefix: "db/a b", "list-type": "2" },
      now,
    });
    expect(host.url).toBe(
      "https://orbit-backups.fsn1.your-objectstorage.com/?list-type=2&prefix=db%2Fa%20b",
    );
    const path = signRequest(
      { ...config, endpoint: "https://minio:9000", uriStyle: "path" },
      { method: "GET", bucket: "b", key: "x/y.info", now },
    );
    expect(path.url).toBe("https://minio:9000/b/x/y.info");
  });

  it("signs with SigV4 for the region and S3", () => {
    const signed = signRequest(config, {
      method: "DELETE",
      bucket: "b",
      key: "k",
      now,
    });
    expect(signed.headers["x-amz-date"]).toBe("20261030T120000Z");
    expect(signed.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKTEST\/20261030\/fsn1\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(
      signRequest(config, { method: "DELETE", bucket: "b", key: "k", now })
        .headers.authorization,
    ).toBe(signed.headers.authorization);
    expect(
      signRequest(
        { ...config, secretKey: "other" },
        { method: "DELETE", bucket: "b", key: "k", now },
      ).headers.authorization,
    ).not.toBe(signed.headers.authorization);
  });

  it("never deletes outside a directory prefix", async () => {
    const client = createS3Client(config);
    await expect(client.deletePrefix("b", "")).rejects.toThrow();
    await expect(client.deletePrefix("b", "db")).rejects.toThrow();
  });
});
