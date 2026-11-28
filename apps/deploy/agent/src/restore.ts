import type {
  AgentCommand,
  CommandOutput,
} from "~/features/databases/agent-protocol";
import { restoreArgs } from "~/features/databases/engines/postgres/pgbackrest";

import type { AgentContext } from "./agent-context";
import { clusterUnit } from "./cluster";
import { psqlValue } from "./psql";
import { runChecked } from "./run-process";

export const SOURCE_CONFIG_PATH = "/etc/pgbackrest/restore-source.conf";
const RECOVERY_TIMEOUT_MS = 12 * 60 * 60 * 1000;

// pgBackRest logs "restore backup set <label>" at info level.
export function restoredBackupLabel(output: string) {
  return (
    /restore backup set (\S+)/.exec(output)?.[1]?.replace(/,$/, "") ?? null
  );
}

export async function waitForPromotion(
  ctx: AgentContext,
  options: {
    host?: string;
    port?: number;
    binDir?: string;
    timeoutMs?: number;
  } = {},
) {
  const deadline =
    ctx.now().getTime() + (options.timeoutMs ?? RECOVERY_TIMEOUT_MS);
  while (ctx.now().getTime() < deadline) {
    try {
      const inRecovery = await psqlValue(
        ctx,
        "SELECT pg_is_in_recovery()",
        options,
      );
      if (inRecovery === "f") return;
    } catch {
      // Postgres refuses connections until it reaches a consistent state.
    }
    await ctx.sleep(5000);
  }
  throw new Error("Recovery did not finish in time.");
}

// Restores another database's backup into this server's empty cluster, then makes this
// server a database of its own: new stanza in its own repository, then a full backup.
export async function restoreFromSource(
  ctx: AgentContext,
  command: Extract<AgentCommand, { type: "restore" }>,
  dataPath: string,
): Promise<CommandOutput> {
  const redact = [command.sourceRepoConfig];
  await ctx.files.write(SOURCE_CONFIG_PATH, command.sourceRepoConfig, 0o600);
  try {
    await runChecked(ctx.run, "chown", [
      "postgres:postgres",
      SOURCE_CONFIG_PATH,
    ]);
    await runChecked(ctx.run, "systemctl", ["stop", clusterUnit(ctx)]);
    await runChecked(ctx.run, "find", [dataPath, "-mindepth", "1", "-delete"]);
    const restored = await runChecked(
      ctx.run,
      "runuser",
      [
        "-u",
        "postgres",
        "--",
        "pgbackrest",
        ...restoreArgs({
          stanza: command.sourceStanza,
          configPath: SOURCE_CONFIG_PATH,
          pgDataPath: dataPath,
          target: command.target,
        }),
      ],
      { redact, timeoutMs: RECOVERY_TIMEOUT_MS },
    );
    await runChecked(ctx.run, "systemctl", ["start", clusterUnit(ctx)]);
    await waitForPromotion(ctx);
    // The source config holds the source's cipher pass. The promoted cluster no longer needs it.
    await psqlValue(ctx, "ALTER SYSTEM RESET restore_command");
    await psqlValue(ctx, "SELECT pg_reload_conf()");
    await runChecked(ctx.run, "runuser", [
      "-u",
      "postgres",
      "--",
      "pgbackrest",
      `--stanza=${ctx.config.stanza}`,
      "stanza-create",
    ]);
    await runChecked(
      ctx.run,
      "runuser",
      [
        "-u",
        "postgres",
        "--",
        "pgbackrest",
        `--stanza=${ctx.config.stanza}`,
        "--type=full",
        "backup",
      ],
      { timeoutMs: 24 * 60 * 60 * 1000 },
    );
    return {
      kind: "restore",
      restoredBackup: restoredBackupLabel(
        `${restored.stdout}\n${restored.stderr}`,
      ),
    };
  } finally {
    await ctx.files.remove(SOURCE_CONFIG_PATH);
  }
}
