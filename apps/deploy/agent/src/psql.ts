import type { AgentContext } from "./agent-context";
import { runChecked } from "./run-process";

export interface PsqlOptions {
  database?: string;
  // A socket directory, for test-restore clusters.
  host?: string;
  port?: number;
  // Strings that must never appear in an error message.
  redact?: string[];
  binDir?: string;
}

// Runs SQL as the postgres superuser over the local socket. SQL goes through stdin, so it never shows in ps.
// Returns the rows of the last statement, split on tabs.
export async function psql(
  ctx: Pick<AgentContext, "run">,
  sql: string,
  options: PsqlOptions = {},
) {
  const args = [
    "-u",
    "postgres",
    "--",
    options.binDir ? `${options.binDir}/psql` : "psql",
    "-X",
    "-q",
    "-A",
    "-t",
    "-F",
    "\t",
    "-v",
    "ON_ERROR_STOP=1",
    "-d",
    options.database ?? "postgres",
  ];
  if (options.host) args.push("-h", options.host);
  if (options.port) args.push("-p", String(options.port));
  const result = await runChecked(ctx.run, "runuser", args, {
    input: sql.endsWith(";") ? `${sql}\n` : `${sql};\n`,
    redact: options.redact,
    timeoutMs: 10 * 60 * 1000,
  });
  return result.stdout
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => line.split("\t"));
}

export async function psqlValue(
  ctx: Pick<AgentContext, "run">,
  sql: string,
  options: PsqlOptions = {},
) {
  const rows = await psql(ctx, sql, options);
  return rows[0]?.[0] ?? null;
}
