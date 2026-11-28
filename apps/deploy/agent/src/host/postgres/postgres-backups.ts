import type { HostCommandOutput } from "~/features/apps/host-protocol";
import {
  HOST_PATHS,
  STANZA,
} from "~/features/app-databases/engine/shared-postgres";
import { parsePgbackrestInfo } from "~/features/databases/engines/postgres/pgbackrest";

import type { PgCtx } from "./postgres-exec";
import { pgbackrest } from "./postgres-exec";

const BACKUP_TIMEOUT_MS = 24 * 60 * 60 * 1000;

export async function hasBackupConfig(ctx: PgCtx) {
  return (
    (await ctx.files.read(`${HOST_PATHS.pgbackrest}/pgbackrest.conf`)) !== null
  );
}

// Raw `pgbackrest info --output=json`. Dokkr parses it with parsePgbackrestInfo.
export async function readBackupInfo(ctx: PgCtx): Promise<unknown> {
  const info = await pgbackrest(ctx, ["--output=json", "info"], {
    timeoutMs: 120_000,
  });
  return JSON.parse(info.stdout) as unknown;
}

export async function backupPostgres(
  ctx: PgCtx,
  backupType: "full" | "diff",
): Promise<HostCommandOutput> {
  if (!(await hasBackupConfig(ctx))) {
    throw new Error("This server has no backup storage.");
  }
  await pgbackrest(ctx, [`--type=${backupType}`, "backup"], {
    timeoutMs: BACKUP_TIMEOUT_MS,
  });
  const timeline = parsePgbackrestInfo(await readBackupInfo(ctx), STANZA);
  return {
    kind: "postgresBackup",
    label: timeline?.backups.at(-1)?.label ?? null,
  };
}
