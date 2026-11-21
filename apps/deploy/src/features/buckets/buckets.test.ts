import { describe, expect, it } from "vitest";
import {
  appBucketPrefix,
  BUCKET_ENV_KEYS,
  bucketEnv,
  bucketEnvKeys,
  bucketNameSchema,
  mergeBucketEnv,
} from "~/features/buckets/buckets";

describe("bucket names", () => {
  it.each(["abc", "acme-uploads", "a1-b2-c3", "x".repeat(63)])(
    "accepts %s",
    (name) => {
      expect(bucketNameSchema.safeParse(name).success).toBe(true);
    },
  );

  it.each([
    ["ab", /at least 3/],
    ["x".repeat(64), /at most 63/],
    ["Acme", /lowercase/],
    ["acme.uploads", /lowercase/],
    ["acme_uploads", /lowercase/],
    ["-acme", /Start and end/],
    ["acme-", /Start and end/],
    ["xn--acme", /xn--/],
    ["acme-s3alias", /reserved/],
  ])("refuses %s", (name, message) => {
    const parsed = bucketNameSchema.safeParse(name);
    expect(parsed.success).toBe(false);
    expect(
      parsed.error?.issues.map((issue) => issue.message).join(" "),
    ).toMatch(message);
  });

  it("trims spaces", () => {
    expect(bucketNameSchema.parse("  acme  ")).toBe("acme");
  });
});

describe("bucket env", () => {
  const input = {
    endpoint: "https://fsn1.your-objectstorage.com",
    location: "fsn1",
    bucket: "acme",
    accessKey: "AK",
    secretKey: "SK",
  };

  it("gives each app its own folder", () => {
    expect(appBucketPrefix("shop")).toBe("apps/shop/");
  });

  it("sets S3_* and AWS_* names, with S3_PREFIX only for a folder", () => {
    const withFolder = bucketEnv({ ...input, prefix: "apps/shop/" });
    expect(withFolder).toEqual({
      S3_ENDPOINT: "https://fsn1.your-objectstorage.com",
      S3_REGION: "fsn1",
      S3_BUCKET: "acme",
      S3_PREFIX: "apps/shop/",
      S3_ACCESS_KEY_ID: "AK",
      S3_SECRET_ACCESS_KEY: "SK",
      AWS_ACCESS_KEY_ID: "AK",
      AWS_SECRET_ACCESS_KEY: "SK",
      AWS_REGION: "fsn1",
      AWS_ENDPOINT_URL_S3: "https://fsn1.your-objectstorage.com",
    });
    expect(Object.keys(withFolder).sort()).toEqual([...BUCKET_ENV_KEYS].sort());
    const whole = bucketEnv({ ...input, prefix: null });
    expect(whole).not.toHaveProperty("S3_PREFIX");
    expect(Object.keys(whole).sort()).toEqual(bucketEnvKeys(null).sort());
    expect(bucketEnvKeys("apps/shop/")).toContain("S3_PREFIX");
  });

  it("lets the app's own variables win", () => {
    const merged = mergeBucketEnv(bucketEnv({ ...input, prefix: null }), {
      AWS_ACCESS_KEY_ID: "ses-key",
      PORT: "3000",
    });
    expect(merged.AWS_ACCESS_KEY_ID).toBe("ses-key");
    expect(merged.S3_ACCESS_KEY_ID).toBe("AK");
    expect(merged.PORT).toBe("3000");
  });
});
