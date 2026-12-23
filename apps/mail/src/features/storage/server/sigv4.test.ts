import { describe, expect, it } from "vitest";
import { signObjectRequest } from "~/features/storage/server/sigv4";

// The "GET Object" example of AWS's Signature V4 docs ("Transferring payload in a single chunk").
const aws = {
  endpoint: "https://s3.amazonaws.com",
  region: "us-east-1",
  bucket: "examplebucket",
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
  uriStyle: "host" as const,
};

describe("signObjectRequest", () => {
  it("matches AWS's published signature", () => {
    const signed = signObjectRequest(aws, {
      method: "GET",
      key: "test.txt",
      headers: { Range: "bytes=0-9" },
      now: new Date("2013-05-24T00:00:00Z"),
      payloadHash:
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    });
    expect(signed.url).toBe("https://examplebucket.s3.amazonaws.com/test.txt");
    expect(signed.headers.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
    );
  });

  it("puts the bucket in the path for path-style servers and encodes keys", () => {
    const signed = signObjectRequest(
      { ...aws, endpoint: "http://minio:9000", uriStyle: "path" },
      { method: "PUT", key: "ws/a b+c" },
    );
    expect(signed.url).toBe("http://minio:9000/examplebucket/ws/a%20b%2Bc");
    expect(signed.headers["x-amz-content-sha256"]).toBe("UNSIGNED-PAYLOAD");
  });
});
