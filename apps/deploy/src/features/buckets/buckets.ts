import { z } from "zod/v4";
import { findLocation } from "~/features/locations/locations";

// Object Storage runs only in these locations.
export const BUCKET_LOCATIONS = ["fsn1", "nbg1", "hel1"] as const;
export type BucketLocation = (typeof BUCKET_LOCATIONS)[number];

// Hetzner's /pricing has no Object Storage, so Dokkr shows no amount and links here.
export const OBJECT_STORAGE_PRICING_URL =
  "https://www.hetzner.com/storage/object-storage/";

export function bucketLocationLabel(location: string) {
  const found = findLocation(location);
  return found ? `${found.city} (${location})` : location;
}

// S3 naming rules, without dots: a dot breaks TLS for host-style bucket URLs.
export const bucketNameSchema = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters.")
  .max(63, "Use at most 63 characters.")
  .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens only.")
  .regex(/^[a-z0-9].*[a-z0-9]$/, "Start and end with a letter or a number.")
  .refine((name) => !name.startsWith("xn--"), "Do not start with xn--.")
  .refine(
    (name) => !name.endsWith("-s3alias") && !name.endsWith("--ol-s3"),
    "This ending is reserved.",
  );

export const createBucketInput = z.object({
  name: bucketNameSchema,
  location: z.enum(BUCKET_LOCATIONS),
});

export const deleteBucketInput = z.object({ id: z.uuid() });

export const attachBucketInput = z.object({
  appId: z.uuid(),
  bucketId: z.uuid(),
  // Off: the app gets the whole bucket.
  ownFolder: z.boolean().default(true),
});

export const detachBucketInput = z.object({ appId: z.uuid() });

export const BUCKET_OPERATIONS = [
  "bucket.create",
  "bucket.delete",
  "app.bucket_attach",
  "app.bucket_detach",
] as const;

export const planBucketInput = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("bucket.create"), input: createBucketInput }),
  z.object({ operation: z.literal("bucket.delete"), input: deleteBucketInput }),
  z.object({
    operation: z.literal("app.bucket_attach"),
    input: attachBucketInput,
  }),
  z.object({
    operation: z.literal("app.bucket_detach"),
    input: detachBucketInput,
  }),
]);

// The folder an app gets in a shared bucket. Apps with their own folder do not overwrite each other.
export function appBucketPrefix(appSlug: string) {
  return `apps/${appSlug}/`;
}

// S3_* for apps that read their own names, AWS_* for the AWS SDKs and CLIs.
export const BUCKET_ENV_KEYS = [
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_BUCKET",
  "S3_PREFIX",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_REGION",
  "AWS_ENDPOINT_URL_S3",
] as const;

export function bucketEnvKeys(prefix: string | null) {
  return BUCKET_ENV_KEYS.filter((key) => key !== "S3_PREFIX" || prefix);
}

export function bucketEnv(input: {
  endpoint: string;
  location: string;
  bucket: string;
  prefix: string | null;
  accessKey: string;
  secretKey: string;
}) {
  const env: Record<string, string> = {
    S3_ENDPOINT: input.endpoint,
    S3_REGION: input.location,
    S3_BUCKET: input.bucket,
    ...(input.prefix ? { S3_PREFIX: input.prefix } : {}),
    S3_ACCESS_KEY_ID: input.accessKey,
    S3_SECRET_ACCESS_KEY: input.secretKey,
    AWS_ACCESS_KEY_ID: input.accessKey,
    AWS_SECRET_ACCESS_KEY: input.secretKey,
    AWS_REGION: input.location,
    AWS_ENDPOINT_URL_S3: input.endpoint,
  };
  return env;
}

// The app's own variables win over the bucket's, so a key the person set keeps working.
export function mergeBucketEnv(
  bucket: Record<string, string>,
  own: Record<string, string>,
) {
  return { ...bucket, ...own };
}
