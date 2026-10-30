import {
  PGBACKREST_CONFIG,
  POSTGRES_CONTAINER,
  POSTGRES_UID,
  STANZA,
} from "~/features/app-databases/engine/shared-postgres";

import type { HostContext } from "../host-context";
import { runChecked } from "../../run-process";

export type PgCtx = Pick<
  HostContext,
  "run" | "files" | "sleep" | "now" | "log"
>;

const SQL_TIMEOUT_MS = 10 * 60 * 1000;

// Runs SQL as the postgres superuser inside a container. The SQL goes through stdin,
// so a password verifier never shows in argv or `ps`. Returns rows split on tabs.
export async function containerPsql(
  ctx: PgCtx,
  sql: string,
  options: { container?: string; database?: string; redact?: string[] } = {},
) {
  const result = await runChecked(
    ctx.run,
    "docker",
    [
      "exec",
      "--interactive",
      "--user",
      "postgres",
      options.container ?? POSTGRES_CONTAINER,
      "psql",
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
    ],
    {
      input: sql.endsWith(";") ? `${sql}\n` : `${sql};\n`,
      redact: options.redact,
      timeoutMs: SQL_TIMEOUT_MS,
    },
  );
  return result.stdout
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => line.split("\t"));
}

export async function containerPsqlValue(
  ctx: PgCtx,
  sql: string,
  options: Parameters<typeof containerPsql>[2] = {},
) {
  const rows = await containerPsql(ctx, sql, options);
  return rows[0]?.[0] ?? null;
}

// pgBackRest inside the live container, as the postgres user.
export function pgbackrest(
  ctx: PgCtx,
  args: string[],
  options: Parameters<typeof runChecked>[3] = {},
) {
  return runChecked(
    ctx.run,
    "docker",
    [
      "exec",
      "--user",
      "postgres",
      POSTGRES_CONTAINER,
      "pgbackrest",
      `--config=${PGBACKREST_CONFIG}`,
      `--stanza=${STANZA}`,
      ...args,
    ],
    options,
  );
}

// A directory the containers' postgres user owns. The agent runs as root.
export async function ownedDirectory(ctx: PgCtx, path: string) {
  await runChecked(ctx.run, "install", [
    "-d",
    "-m",
    "0700",
    "-o",
    String(POSTGRES_UID),
    "-g",
    String(POSTGRES_UID),
    path,
  ]);
}

// Writes a file 0600 for the containers' postgres user.
export async function writeOwned(ctx: PgCtx, path: string, content: string) {
  await ctx.files.write(path, content, 0o600);
  await runChecked(ctx.run, "chown", [`${POSTGRES_UID}:${POSTGRES_UID}`, path]);
}

export interface ContainerState {
  running: boolean;
  status: string;
  spec: string | null;
}

// Null when the container does not exist.
export async function inspectContainer(
  ctx: PgCtx,
  name: string,
): Promise<ContainerState | null> {
  const result = await ctx.run("docker", [
    "inspect",
    "--type",
    "container",
    "--format",
    "{{json .State}}|{{json .Config.Labels}}",
    name,
  ]);
  if (result.code !== 0) return null;
  const [state = "null", labels = "null"] = result.stdout.trim().split("|");
  const parsedState = JSON.parse(state) as { Status?: string } | null;
  const parsedLabels = JSON.parse(labels) as Record<string, string> | null;
  const status = parsedState?.Status ?? "unknown";
  return {
    running: status === "running",
    status,
    spec: parsedLabels?.["orbit.postgres-spec"] ?? null,
  };
}

// Waits until Postgres in the container accepts connections. Fails early when the container stops.
export async function waitUntilReady(
  ctx: PgCtx,
  container: string,
  timeoutMs: number,
) {
  const deadline = ctx.now().getTime() + timeoutMs;
  for (let attempt = 0; ctx.now().getTime() < deadline; attempt += 1) {
    const ready = await ctx.run("docker", [
      "exec",
      container,
      "pg_isready",
      "--quiet",
    ]);
    if (ready.code === 0) return;
    if (attempt % 5 === 4) {
      const state = await inspectContainer(ctx, container);
      if (!state?.running) {
        const logs = await ctx.run("docker", [
          "logs",
          "--tail",
          "20",
          container,
        ]);
        throw new Error(
          `Postgres stopped while starting: ${(logs.stderr || logs.stdout).trim().slice(-1500)}`,
        );
      }
    }
    await ctx.sleep(2000);
  }
  throw new Error("Postgres did not start in time.");
}
