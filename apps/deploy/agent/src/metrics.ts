import type { AgentMetrics } from "~/features/databases/agent-protocol";
import { PGDATA_ROOT } from "~/features/databases/engines/postgres/cloud-init";
import { METRICS_QUERIES } from "~/features/databases/engines/postgres/sql";

import type { AgentContext } from "./agent-context";
import { psql, psqlValue } from "./psql";

// Collects the heartbeat metrics.
export function createMetricsCollector(ctx: AgentContext) {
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
      return {
        up: true,
        version,
        inRecovery,
        connections,
        maxConnections,
        databases,
      };
    } catch {
      return {
        up: false,
        version: null,
        inRecovery: false,
        connections: 0,
        maxConnections: 0,
        databases: [],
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

  return async function collect(): Promise<AgentMetrics> {
    return {
      collectedAt: ctx.now().toISOString(),
      postgres: await postgres(),
      disk: await disk(),
    };
  };
}
