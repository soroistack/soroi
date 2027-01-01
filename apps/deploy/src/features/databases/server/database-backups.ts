import type { ResultRequest } from "~/features/databases/agent-protocol";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { OffsiteConfig } from "~/features/offsite-backups/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import { MAX_BACKUP_PARTS } from "~/features/databases/agent-protocol";
import { enqueueCommand } from "~/features/databases/server/agent-commands";
import {
  DatabaseBackup,
  ManagedDatabase,
} from "~/features/databases/server/schema";
import {
  managedCopyKey,
  nightStart,
  OFFSITE_RETENTION_DAYS,
  STALE_COPY_MS,
  UPLOAD_URL_TTL_SECONDS,
} from "~/features/offsite-backups/offsite-backups";
import { presignUrl } from "~/providers/object-storage/s3";

export type BackupRow = typeof DatabaseBackup.$inferSelect;

export async function offsiteFromEnv() {
  const { offsiteConfigFromEnv } =
    await import("~/features/offsite-backups/server/service");
  return offsiteConfigFromEnv();
}

export function requireOffsite(config: OffsiteConfig | null) {
  if (!config) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Managed databases are not available yet.",
    });
  }
  return config;
}

function partUrls(
  config: OffsiteConfig,
  input: {
    method: "GET" | "PUT";
    objectKey: string;
    parts: number;
    now: Date;
  },
) {
  return Array.from({ length: input.parts }, (_, part) =>
    presignUrl(config.s3, {
      method: input.method,
      bucket: config.bucket,
      key: `${input.objectKey}.part${String(part).padStart(2, "0")}`,
      expiresSeconds: UPLOAD_URL_TTL_SECONDS,
      now: input.now,
    }),
  ).join("\n");
}

export function restoreSourceOf(
  config: OffsiteConfig,
  backup: BackupRow,
  now: Date,
) {
  return {
    urls: partUrls(config, {
      method: "GET",
      objectKey: backup.objectKey,
      parts: backup.parts ?? 1,
      now,
    }),
    passphrase: config.passphrase,
  };
}

export async function queueBackup(
  db: DbOrTx,
  input: {
    databaseId: string;
    config: OffsiteConfig;
    now: Date;
    planId?: string;
  },
  box: SecretBox,
) {
  const objectKey = managedCopyKey(input.databaseId, input.now);
  const command = await enqueueCommand(
    db,
    {
      target: { databaseId: input.databaseId },
      command: {
        type: "backupNow",
        urls: partUrls(input.config, {
          method: "PUT",
          objectKey,
          parts: MAX_BACKUP_PARTS,
          now: input.now,
        }),
        passphrase: input.config.passphrase,
      },
      planId: input.planId,
    },
    box,
  );
  await db.insert(DatabaseBackup).values({
    databaseId: input.databaseId,
    commandId: command.id,
    objectKey,
    status: "queued",
    createdAt: input.now,
  });
  return command;
}

export async function recordBackupResult(
  db: DbOrTx,
  input: { commandId: string; result: ResultRequest; now: Date },
) {
  const { ok, output, error } = input.result;
  await db
    .update(DatabaseBackup)
    .set(
      ok && output.kind === "backup"
        ? {
            status: "uploaded",
            sizeBytes: output.sizeBytes,
            parts: output.parts,
            error: null,
            finishedAt: input.now,
          }
        : {
            status: "failed",
            error: (error ?? "The backup failed.").slice(0, 500),
            finishedAt: input.now,
          },
    )
    .where(eq(DatabaseBackup.commandId, input.commandId));
}

export async function listBackups(db: DbOrTx, databaseId: string, now: Date) {
  return db
    .select()
    .from(DatabaseBackup)
    .where(
      and(
        eq(DatabaseBackup.databaseId, databaseId),
        gte(
          DatabaseBackup.createdAt,
          new Date(now.getTime() - OFFSITE_RETENTION_DAYS * 86_400_000),
        ),
      ),
    )
    .orderBy(desc(DatabaseBackup.createdAt));
}

export async function restorableBackups(
  db: DbOrTx,
  databaseId: string,
  now: Date,
) {
  return (await listBackups(db, databaseId, now)).filter(
    (backup) => backup.status === "uploaded",
  );
}

export async function queueNightlyBackups(
  db: DbOrTx,
  input: { config: OffsiteConfig; now: Date },
  box: SecretBox,
) {
  const databases = await db
    .select({ id: ManagedDatabase.id })
    .from(ManagedDatabase)
    .where(inArray(ManagedDatabase.status, ["available", "degraded"]));
  let queued = 0;
  for (const { id } of databases) {
    const [tonight] = await db
      .select({ id: DatabaseBackup.id })
      .from(DatabaseBackup)
      .where(
        and(
          eq(DatabaseBackup.databaseId, id),
          gte(DatabaseBackup.createdAt, nightStart(input.now)),
        ),
      )
      .limit(1);
    if (tonight) continue;
    await queueBackup(db, { databaseId: id, ...input }, box);
    queued += 1;
  }
  return queued;
}

export async function failStaleBackups(db: DbOrTx, now: Date) {
  await db
    .update(DatabaseBackup)
    .set({
      status: "failed",
      error: "The database did not answer. Is it running?",
      finishedAt: now,
    })
    .where(
      and(
        eq(DatabaseBackup.status, "queued"),
        lt(DatabaseBackup.createdAt, new Date(now.getTime() - STALE_COPY_MS)),
      ),
    );
}

export async function reportFailedBackups(db: DbOrTx, now: Date) {
  const failed = await db
    .update(DatabaseBackup)
    .set({ alertedAt: now })
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.id, DatabaseBackup.databaseId),
        eq(DatabaseBackup.status, "failed"),
        isNull(DatabaseBackup.alertedAt),
      ),
    )
    .returning({ name: ManagedDatabase.name, error: DatabaseBackup.error });
  if (failed.length === 0) return;
  await recordEvent(db, {
    workspaceId: null,
    actor: SYSTEM_AUDIT_ACTOR,
    type: "offsite.copies_failed",
    subject: { type: "offsite_copy", id: null, label: "Nightly locked copies" },
    details: {
      failed: failed.length,
      copies: failed
        .slice(0, 10)
        .map((row) => `managed database ${row.name}: ${row.error}`),
    },
  });
}
