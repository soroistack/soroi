import type {
  AgentCommand,
  CommandOutput,
} from "~/features/databases/agent-protocol";
import {
  countRowsQuery,
  METRICS_QUERIES,
} from "~/features/databases/engines/postgres/sql";

import type { AgentContext } from "./agent-context";
import { restoreCopy } from "./database-copy";
import { psql } from "./psql";
import { runChecked } from "./run-process";

export async function runTestRestore(
  ctx: AgentContext,
  command: Extract<AgentCommand, { type: "testRestore" }>,
): Promise<CommandOutput> {
  await ctx.run("pg_dropcluster", ["--stop", ctx.config.pgVersion, "main"]);
  await runChecked(ctx.run, "pg_createcluster", [
    ctx.config.pgVersion,
    "main",
    "--start",
  ]);
  await restoreCopy(ctx, command);
  let tables = 0;
  let rows = 0;
  for (const [database] of await psql(ctx, METRICS_QUERIES.databases)) {
    if (!database) continue;
    for (const [schema, table] of await psql(ctx, METRICS_QUERIES.userTables, {
      database,
    })) {
      if (!schema || !table) continue;
      const [count] = await psql(ctx, countRowsQuery(schema, table), {
        database,
      });
      tables += 1;
      rows += Number(count?.[0] ?? 0);
    }
  }
  return { kind: "testRestore", tables, rows };
}
