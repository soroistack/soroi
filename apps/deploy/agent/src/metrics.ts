import type { AgentMetrics } from "~/features/databases/agent-protocol";
import { SENTINEL_INTERVAL_MS } from "~/features/databases/agent-protocol";
import { PGDATA_ROOT } from "~/features/databases/engines/postgres/cloud-init";
import {
  METRICS_QUERIES,
  sentinelInsertStatement,
  sentinelLatestQuery,
  sentinelSetupStatements,
} from "~/features/databases/engines/postgres/sql";

import type { AgentContext } from "./agent-context";
import { psql, psqlValue } from "./psql";

const INFO_INTERVAL_MS = 5 * 60 * 1000;

// psql prints NULL as an empty field.
function emptyToNull(value: string | undefined) {
  return value === undefined || value === "" ? null : value;
}

// Collects the heartbeat metrics. Keeps the pgBackRest info and the sentinel between calls,
// because both cost an S3 round trip or a WAL write.
export function createMetricsCollector(ctx: AgentContext) {
  let info: { at: number; value: unknown } | null = null;
  let sentinel: { at: number; value: AgentMetrics["sentinel"] } | null = null;

  async function postgres() {
    try {
      const version = await psqlValue(ctx, METRICS_QUERIES.version);
      const inRecovery =
        (await psqlValue(ctx, METRICS_QUERIES.inRecovery)) === "t";
      const connections = Number(
        await psqlValue(ctx, METRICS_QUERIES.connections),
      );
      const maxConnections = Number(
        await psqlValue(ctx, METRICS_QUERIES.maxConnections),
      );
      const databases = (await psql(ctx, METRICS_QUERIES.databaseSizes)).map(
        ([name, size]) => ({
          name: name ?? "",
          sizeBytes: Number(size ?? 0),
        }),
      );
      const [archiver] = await psql(ctx, METRICS_QUERIES.archiver);
      return {
        postgres: {
          up: true,
          version,
          inRecovery,
          connections,
          maxConnections,
          databases,
        },
        archiver: {
          lastArchivedAt: emptyToNull(archiver?.[0]),
          lastFailedArchiveAt: emptyToNull(archiver?.[1]),
          failedArchiveCount: Number(archiver?.[2] ?? 0),
        },
      };
    } catch {
      return {
        postgres: {
          up: false,
          version: null,
          inRecovery: false,
          connections: 0,
          maxConnections: 0,
          databases: [],
        },
        archiver: {
          lastArchivedAt: null,
          lastFailedArchiveAt: null,
          failedArchiveCount: 0,
        },
      };
    }
  }

  async function disk() {
    try {
      const result = await ctx.run("df", [
        "-B1",
        "--output=size,used",
        PGDATA_ROOT,
      ]);
      const [, values] = result.stdout.trim().split("\n");
      const [size, used] = (values ?? "").trim().split(/\s+/).map(Number);
      if (size === undefined || used === undefined || Number.isNaN(size))
        return null;
      return { path: PGDATA_ROOT, totalBytes: size, usedBytes: used };
    } catch {
      return null;
    }
  }

  async function backupInfo(now: number) {
    if (info && now - info.at < INFO_INTERVAL_MS) return info.value;
    try {
      const result = await ctx.run("runuser", [
        "-u",
        "postgres",
        "--",
        "pgbackrest",
        `--stanza=${ctx.config.stanza}`,
        "--output=json",
        "info",
      ]);
      const value: unknown =
        result.code === 0 ? JSON.parse(result.stdout) : null;
      info = { at: now, value };
      return value;
    } catch {
      info = { at: now, value: null };
      return null;
    }
  }

  // Writes one sentinel row every interval on a primary. Test restores check these rows.
  async function writeSentinel(now: number, primary: boolean) {
    if (sentinel && now - sentinel.at < SENTINEL_INTERVAL_MS)
      return sentinel.value;
    try {
      if (primary) {
        await psql(ctx, sentinelSetupStatements().join(";\n"));
        await psql(ctx, sentinelInsertStatement());
      }
      const [row] = await psql(ctx, sentinelLatestQuery());
      const value =
        row?.[0] && row[1] ? { seq: Number(row[0]), writtenAt: row[1] } : null;
      sentinel = { at: now, value };
      return value;
    } catch {
      return sentinel?.value ?? null;
    }
  }

  return async function collect(): Promise<AgentMetrics> {
    const now = ctx.now().getTime();
    const pg = await postgres();
    const primary = pg.postgres.up && !pg.postgres.inRecovery;
    return {
      collectedAt: new Date(now).toISOString(),
      postgres: pg.postgres,
      disk: await disk(),
      backup: { info: await backupInfo(now), ...pg.archiver },
      sentinel: pg.postgres.up ? await writeSentinel(now, primary) : null,
    };
  };
}
