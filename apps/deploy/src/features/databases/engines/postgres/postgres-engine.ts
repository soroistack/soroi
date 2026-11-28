import type { DatabaseEngineModule } from "~/features/databases/engines/engine";
import {
  POSTGRES_PORT,
  POSTGRES_VERSIONS,
} from "~/features/databases/databases";
import { renderCloudInit } from "~/features/databases/engines/postgres/cloud-init";
import {
  DEFAULT_STANZA,
  parsePgbackrestInfo,
  recoverableWindow,
  renderPgbackrestConfig,
} from "~/features/databases/engines/postgres/pgbackrest";

export const postgresEngine: DatabaseEngineModule = {
  engine: "postgres",
  versions: POSTGRES_VERSIONS,
  defaultVersion: "17",
  port: POSTGRES_PORT,
  backupSetName: DEFAULT_STANZA,
  renderUserData: renderCloudInit,
  renderBackupConfig: renderPgbackrestConfig,
  parseBackupInfo: (raw) => parsePgbackrestInfo(raw, DEFAULT_STANZA),
  recoverableWindow,
};
