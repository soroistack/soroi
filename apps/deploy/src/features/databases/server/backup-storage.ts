import type { RepoSettings } from "~/features/databases/engines/postgres/pgbackrest";
import {
  endpointForLocation,
  parseS3Endpoint,
} from "~/features/databases/engines/postgres/pgbackrest";

// Where pgBackRest repositories live. One operator-made bucket per location.
export interface BackupStorageConfig {
  accessKey: string;
  secretKey: string;
  buckets: Record<string, string>;
  endpointTemplate: string;
  uriStyle: "host" | "path";
  verifyTls?: boolean;
}

// Loaded on use: the operation registry imports this file, and env must not load in unit tests.
export async function backupStorageFromEnv(): Promise<BackupStorageConfig> {
  const { env } = await import("~/platform/env");
  return {
    accessKey: env.BACKUP_S3_ACCESS_KEY,
    secretKey: env.BACKUP_S3_SECRET_KEY,
    buckets: env.BACKUP_S3_BUCKETS,
    endpointTemplate: env.BACKUP_S3_ENDPOINT_TEMPLATE,
    uriStyle: env.BACKUP_S3_URI_STYLE,
  };
}

export function backupLocations(config: BackupStorageConfig) {
  if (!config.accessKey || !config.secretKey) return [];
  return Object.keys(config.buckets).sort();
}

export function bucketFor(config: BackupStorageConfig, location: string) {
  if (!config.accessKey || !config.secretKey) return null;
  return config.buckets[location] ?? null;
}

export function repoPathOf(databaseId: string) {
  return `/${databaseId}`;
}

export function endpointUrlFor(config: BackupStorageConfig, location: string) {
  return endpointForLocation(config.endpointTemplate, location);
}

// The pgBackRest repository of one database. Each has its own path and cipher pass in the shared bucket.
export function repoSettingsFor(
  config: BackupStorageConfig,
  input: {
    location: string;
    bucket: string;
    repoPath: string;
    cipherPass: string;
    retentionDays: number;
  },
): RepoSettings {
  return {
    endpoint: parseS3Endpoint(endpointUrlFor(config, input.location), {
      uriStyle: config.uriStyle,
      verifyTls: config.verifyTls ?? true,
    }),
    region: input.location,
    bucket: input.bucket,
    path: input.repoPath,
    accessKey: config.accessKey,
    secretKey: config.secretKey,
    cipherPass: input.cipherPass,
    retention: { type: "time", days: input.retentionDays },
  };
}
