import type { ObjectStorageKeys } from "~/providers/object-storage/app-storage";

// The one source of app bucket keys. Today it is the global APP_BUCKETS_S3_* setting. A per-server
// source (self-hosted S3 with per-app keys) can replace this function without touching its callers.
// Null when app buckets are off. Loaded on use: the operations registry imports callers.
export async function appBucketCredentials(): Promise<ObjectStorageKeys | null> {
  const { env } = await import("~/platform/env");
  if (!env.APP_BUCKETS_S3_ACCESS_KEY || !env.APP_BUCKETS_S3_SECRET_KEY) {
    return null;
  }
  return {
    accessKey: env.APP_BUCKETS_S3_ACCESS_KEY,
    secretKey: env.APP_BUCKETS_S3_SECRET_KEY,
    devEndpoint:
      env.APP_ENV === "development" && env.APP_BUCKETS_S3_DEV_ENDPOINT
        ? env.APP_BUCKETS_S3_DEV_ENDPOINT
        : null,
  };
}
