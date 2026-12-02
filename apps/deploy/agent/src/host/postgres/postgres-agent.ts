import type {
  HostCommand,
  HostCommandOutput,
} from "~/features/apps/host-protocol";
import { POSTGRES_HOST_COMMANDS } from "~/features/apps/host-protocol";

import type { HostContext } from "../host-context";
import {
  createAppDatabase,
  dropAppDatabase,
  grantDatabaseAccess,
  revokeDatabaseAccess,
  rotateAppDatabasePassword,
} from "./app-database-commands";
import { backupPostgres } from "./postgres-backups";
import { uploadPostgresDumps } from "./postgres-dumps";
import { ensurePostgres, removePostgres } from "./postgres-instance";
import { createPostgresMetricsCollector } from "./postgres-metrics";
import {
  copyDatabaseFromRestore,
  dropPostgresRestore,
  restorePostgresCopy,
} from "./restore-copy";

export type PostgresCommand = Extract<
  HostCommand,
  { type: (typeof POSTGRES_HOST_COMMANDS)[number] }
>;

const TYPES: readonly string[] = POSTGRES_HOST_COMMANDS;

export function isPostgresCommand(
  command: HostCommand,
): command is PostgresCommand {
  return TYPES.includes(command.type);
}

export function isPostgresCommandType(type: string) {
  return TYPES.includes(type);
}

// Setup and role changes share the build lane, so they run before a deploy queued after them.
// Backups and restores take long and get a lane of their own.
export function postgresLaneOf(command: { type: string }) {
  return command.type === "backupPostgres" ||
    command.type === "restorePostgresCopy" ||
    command.type === "copyDatabaseFromRestore" ||
    command.type === "dropPostgresRestore" ||
    command.type === "uploadPostgresDumps"
    ? "postgres"
    : "build";
}

// Secrets in a command. They never reach an error message.
export function postgresSecrets(command: HostCommand): string[] {
  switch (command.type) {
    case "ensurePostgres":
      return command.backup
        ? [command.backup.password, command.backup.cipherPass]
        : [];
    case "createAppDatabase":
    case "rotateAppDatabasePassword":
    case "grantDatabaseAccess":
      return [command.password];
    case "uploadPostgresDumps":
      return [command.passphrase, ...command.dumps.map((dump) => dump.url)];
    default:
      return [];
  }
}

export function createPostgresAgent(ctx: HostContext) {
  const metrics = createPostgresMetricsCollector(ctx);
  return {
    collect: () => metrics.collect(),
    async execute(command: PostgresCommand): Promise<HostCommandOutput> {
      switch (command.type) {
        case "ensurePostgres": {
          const output = await ensurePostgres(ctx, command);
          metrics.invalidate();
          return output;
        }
        case "createAppDatabase":
          return createAppDatabase(ctx, command);
        case "dropAppDatabase":
          return dropAppDatabase(ctx, command);
        case "rotateAppDatabasePassword":
          return rotateAppDatabasePassword(ctx, command);
        case "grantDatabaseAccess":
          return grantDatabaseAccess(ctx, command);
        case "revokeDatabaseAccess":
          return revokeDatabaseAccess(ctx, command);
        case "backupPostgres": {
          const output = await backupPostgres(ctx, command.backupType);
          metrics.invalidate();
          return output;
        }
        case "restorePostgresCopy":
          return restorePostgresCopy(ctx, command);
        case "copyDatabaseFromRestore":
          return copyDatabaseFromRestore(ctx, command);
        case "dropPostgresRestore":
          return dropPostgresRestore(ctx);
        case "uploadPostgresDumps":
          return uploadPostgresDumps(ctx, command);
        case "removePostgres": {
          const output = await removePostgres(ctx);
          metrics.invalidate();
          return output;
        }
      }
    },
  };
}
