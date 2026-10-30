import type { DatabaseEngine } from "~/features/databases/databases";
import type { CloudInitInput } from "~/features/databases/engines/postgres/cloud-init";
import type {
  BackupTimeline,
  PgbackrestConfigInput,
} from "~/features/databases/engines/postgres/pgbackrest";

// What Orbit needs from a database engine. MySQL or Valkey would add sibling modules with the same shape.
export interface DatabaseEngineModule {
  engine: DatabaseEngine;
  versions: readonly string[];
  defaultVersion: string;
  port: number;
  // The server-side name of the backup set, e.g. a pgBackRest stanza.
  backupSetName: string;
  renderUserData: (input: CloudInitInput) => string;
  renderBackupConfig: (input: PgbackrestConfigInput) => string;
  parseBackupInfo: (raw: unknown) => BackupTimeline | null;
  recoverableWindow: (
    timeline: BackupTimeline | null,
    lastArchivedAt: string | null,
  ) => { earliest: string; latest: string } | null;
}
