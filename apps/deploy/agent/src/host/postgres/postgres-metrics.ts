import type { PostgresMetrics } from "~/features/apps/host-protocol";
import {
  HOST_PATHS,
  parsePostgresMetricsRow,
  POSTGRES_CONTAINER,
  POSTGRES_METRICS_QUERY,
  RESTORE_CONTAINER,
  STANZA,
} from "~/features/app-databases/engine/shared-postgres";
import { parsePgbackrestInfo } from "~/features/databases/engines/postgres/pgbackrest";

import type { PgCtx } from "./postgres-exec";
import { parseDockerStats } from "../host-metrics";
import { hasBackupConfig, readBackupInfo } from "./postgres-backups";
import { containerPsqlValue, inspectContainer } from "./postgres-exec";

// pgbackrest info reads object storage, so the heartbeat refreshes it at most this often.
export const BACKUP_INFO_EVERY_MS = 10 * 60 * 1000;

type LastBackup = PostgresMetrics["lastBackup"];

export function lastBackupOf(info: unknown): LastBackup {
  const backup = parsePgbackrestInfo(info, STANZA)
    ?.backups.filter((entry) => !entry.error)
    .at(-1);
  return backup
    ? { label: backup.label, type: backup.type, stoppedAt: backup.stoppedAt }
    : null;
}

// The `postgres` block of the heartbeat. Undefined when the server has no shared Postgres.
export function createPostgresMetricsCollector(ctx: PgCtx) {
  let info: { at: number; raw: unknown } | null = null;
  return {
    // After a backup the next heartbeat reads the backup list again.
    invalidate() {
      info = null;
    },
    async collect(): Promise<PostgresMetrics | undefined> {
      const state = await inspectContainer(ctx, POSTGRES_CONTAINER);
      if (!state) {
        const initialized = await ctx.files.read(
          `${HOST_PATHS.data}/PG_VERSION`,
        );
        return initialized === null ? undefined : emptyMetrics(false);
      }
      const restore = await inspectContainer(ctx, RESTORE_CONTAINER);
      if (!state.running) {
        return { ...emptyMetrics(false), restoreRunning: !!restore?.running };
      }
      const row = parsePostgresMetricsRow(
        (await containerPsqlValue(ctx, POSTGRES_METRICS_QUERY).catch(
          () => null,
        )) ?? "",
      );
      const stats = parseDockerStats(
        (
          await ctx.run("docker", [
            "stats",
            "--no-stream",
            "--format",
            "json",
            POSTGRES_CONTAINER,
          ])
        ).stdout,
      )[0];
      const now = ctx.now().getTime();
      let fresh = false;
      if (
        (!info || now - info.at >= BACKUP_INFO_EVERY_MS) &&
        (await hasBackupConfig(ctx))
      ) {
        const raw = await readBackupInfo(ctx).catch(() => null);
        if (raw !== null) {
          info = { at: now, raw };
          fresh = true;
        }
      }
      return {
        up: row !== null,
        version: row?.version ?? null,
        memoryBytes: stats?.memoryBytes ?? 0,
        memoryLimitBytes: stats?.memoryLimitBytes ?? 0,
        connections: row?.connections ?? 0,
        maxConnections: row?.maxConnections ?? 0,
        databases: row?.databases ?? [],
        lastArchivedAt: row?.lastArchivedAt ?? null,
        lastFailedArchiveAt: row?.lastFailedArchiveAt ?? null,
        lastBackup: info ? lastBackupOf(info.raw) : null,
        ...(fresh && info ? { backupInfo: info.raw } : {}),
        restoreRunning: !!restore?.running,
      };
    },
  };
}

function emptyMetrics(up: boolean): PostgresMetrics {
  return {
    up,
    version: null,
    memoryBytes: 0,
    memoryLimitBytes: 0,
    connections: 0,
    maxConnections: 0,
    databases: [],
    lastArchivedAt: null,
    lastFailedArchiveAt: null,
    lastBackup: null,
    restoreRunning: false,
  };
}
