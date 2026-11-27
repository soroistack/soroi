import { describe, expect, it } from "vitest";
import {
  createS3Client,
  presignUrl,
  signRequest,
} from "~/providers/object-storage/s3";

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
      bucket: "dokkr-backups",
      query: { prefix: "db/a b", "list-type": "2" },
      now,
    });
    expect(host.url).toBe(
      "https://dokkr-backups.fsn1.your-objectstorage.com/?list-type=2&prefix=db%2Fa%20b",
    );
    const path = signRequest(
      { ...config, endpoint: "https://minio:9000", uriStyle: "path" },
      { method: "GET", bucket: "b", key: "x/y.info", now },
    );
    expect(path.url).toBe("https://minio:9000/b/x/y.info");
  });

  it("addresses the service itself for ListBuckets", () => {
    expect(signRequest(config, { method: "GET", bucket: "", now }).url).toBe(
      "https://fsn1.your-objectstorage.com/",
    );
    expect(
      signRequest(
        { ...config, endpoint: "http://localhost:4020", uriStyle: "path" },
        { method: "GET", bucket: "", now },
      ).url,
    ).toBe("http://localhost:4020/");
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

describe("presignUrl", () => {
  it("matches the AWS SigV4 presigned URL example", () => {
    const url = presignUrl(
      {
        endpoint: "https://s3.amazonaws.com",
        region: "us-east-1",
        accessKey: "AKIAIOSFODNN7EXAMPLE",
        secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        uriStyle: "host",
      },
      {
        method: "GET",
        bucket: "examplebucket",
        key: "test.txt",
        expiresSeconds: 86_400,
        now: new Date("2013-05-24T00:00:00Z"),
      },
    );
    expect(url).toBe(
      "https://examplebucket.s3.amazonaws.com/test.txt?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIAIOSFODNN7EXAMPLE%2F20130524%2Fus-east-1%2Fs3%2Faws4_request&X-Amz-Date=20130524T000000Z&X-Amz-Expires=86400&X-Amz-SignedHeaders=host&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404",
    );
  });

  it("signs a PUT for one object and nothing else", () => {
    const put = presignUrl(config, {
      method: "PUT",
      bucket: "dokkr-backups",
      key: "postgres/s1/shop/2026-11-10.dump.gpg",
      expiresSeconds: 21_600,
      now: new Date("2026-11-10T02:00:00Z"),
    });
    const parsed = new URL(put);
    expect(parsed.host).toBe("dokkr-backups.fsn1.your-objectstorage.com");
    expect(parsed.pathname).toBe("/postgres/s1/shop/2026-11-10.dump.gpg");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("21600");
    expect(put).not.toContain(config.secretKey);
  });
});
