// Hetzner Object Storage for app buckets. There is no Cloud API for buckets: they are made and
// removed through S3 itself, one endpoint per location.
import type { S3Client, S3Config } from "~/providers/object-storage/s3";
import { createS3Client } from "~/providers/object-storage/s3";

export interface ObjectStorageKeys {
  accessKey: string;
  secretKey: string;
  // Development only: one S3 endpoint (a local fake or MinIO) for every location.
  devEndpoint: string | null;
}

export function objectStorageEndpoint(
  location: string,
  devEndpoint: string | null,
) {
  return devEndpoint ?? `https://${location}.your-objectstorage.com`;
}

export function objectStorageConfig(
  keys: ObjectStorageKeys,
  location: string,
): S3Config {
  return {
    endpoint: objectStorageEndpoint(location, keys.devEndpoint),
    region: location,
    accessKey: keys.accessKey,
    secretKey: keys.secretKey,
    // Local fakes and MinIO have no wildcard DNS for bucket hosts.
    uriStyle: keys.devEndpoint ? "path" : "host",
  };
}

// The calls Dokkr makes for app buckets. Tests pass an in-memory version of the same shape.
export function createObjectStorage(keys: ObjectStorageKeys) {
  const clients = new Map<string, S3Client>();
  const client = (location: string) => {
    let found = clients.get(location);
    if (!found) {
      found = createS3Client(objectStorageConfig(keys, location));
      clients.set(location, found);
    }
    return found;
  };
  return {
    // Bucket names in one location. An endpoint may list only its own location's buckets.
    listBuckets: async (location: string) =>
      (await client(location).listBuckets()).map((bucket) => bucket.name),
    createBucket: (name: string, location: string) =>
      client(location).createNewBucket(name),
    deleteBucket: (name: string, location: string) =>
      client(location).deleteBucket(name),
    // Null when the bucket does not exist.
    hasObjects: (name: string, location: string) =>
      client(location).hasObjects(name),
  };
}

export type ObjectStorage = ReturnType<typeof createObjectStorage>;
