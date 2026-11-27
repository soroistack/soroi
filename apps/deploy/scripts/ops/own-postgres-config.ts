import { renderPgbackrestConfig } from "../../src/features/databases/engines/postgres/pgbackrest";
import { parseS3Endpoint } from "../../src/features/databases/engines/postgres/pgbackrest";
import { renderPostgresConf } from "../../src/features/databases/engines/postgres/postgres-config";

// Dokkr's own database uses the same renderers as managed databases (dogfood). Only the inputs differ.
export const OWN_STANZA = "dokkr";
export const OWN_PGBACKREST_CONFIG = "/etc/pgbackrest/pgbackrest.conf";
// Postgres shares the server with the Dokkr app, so it gets half of the RAM.
const POSTGRES_SHARE_OF_RAM = 0.5;
// Four weekly fulls: about 4 to 5 weeks of point-in-time recovery.
const FULL_BACKUPS_KEPT = 4;

export interface OwnBackupInput {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
  cipherPass: string;
  pgDataPath: string;
  memoryGb: number;
  cores: number;
}

export function renderOwnPgbackrest(input: OwnBackupInput) {
  return renderPgbackrestConfig({
    repo: {
      type: "s3",
      endpoint: parseS3Endpoint(input.endpoint),
      region: input.region,
      bucket: input.bucket,
      path: "/dokkr-control-plane",
      accessKey: input.accessKey,
      secretKey: input.secretKey,
      cipherPass: input.cipherPass,
      retention: { type: "count", full: FULL_BACKUPS_KEPT },
    },
    stanza: OWN_STANZA,
    pgDataPath: input.pgDataPath,
    pgSocketPath: "/var/run/postgresql",
    processMax: Math.max(1, Math.min(4, Math.floor(input.cores / 2))),
    archiveAsync: true,
  });
}

// A conf.d file for the PGDG cluster. Local connections only, so TLS stays off.
// archive is false until the backup repository exists: a failing archive_command keeps every WAL file.
export function renderOwnPostgresConf(
  input: Pick<OwnBackupInput, "memoryGb" | "cores"> & { archive: boolean },
) {
  return renderPostgresConf({
    memoryGb: Math.max(1, Math.floor(input.memoryGb * POSTGRES_SHARE_OF_RAM)),
    cores: input.cores,
    stanza: OWN_STANZA,
    archive: input.archive,
    ssl: false,
    archiveConfigPath: OWN_PGBACKREST_CONFIG,
    extraLines: ["listen_addresses = 'localhost'"],
  });
}
