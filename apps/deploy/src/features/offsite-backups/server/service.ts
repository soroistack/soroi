import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import type { S3Config } from "~/providers/object-storage/s3";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import {
  listCopyTargets,
  queueDumpUploads,
} from "~/features/app-databases/server/service";
import { hostCommandOutputSchema } from "~/features/apps/host-protocol";
import {
  listDataCopyTargets,
  queueHostCommand,
} from "~/features/apps/server/service";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  appCopyKey,
  DATA_COPY_HOST_PROTOCOL,
  DATA_COPY_MAX_BYTES,
  dataCopyKey,
  DOKKR_DATABASE_NAME,
  dokkrCopyKey,
  nightStart,
  OFFSITE_RETENTION_DAYS,
  STALE_COPY_MS,
  UPLOAD_URL_TTL_SECONDS,
} from "~/features/offsite-backups/offsite-backups";
import {
  OffsiteCopy,
  OffsiteDataCopy,
} from "~/features/offsite-backups/server/schema";
import { presignUrl } from "~/providers/object-storage/s3";

export interface OffsiteConfig {
  s3: S3Config;
  bucket: string;
  passphrase: string;
}

// Null until every OFFSITE_* setting is in .env. Loaded on use: the operations registry imports callers.
export async function offsiteConfigFromEnv(): Promise<OffsiteConfig | null> {
  const { env } = await import("~/platform/env");
  if (
    !env.OFFSITE_S3_ENDPOINT ||
    !env.OFFSITE_S3_REGION ||
    !env.OFFSITE_S3_BUCKET ||
    !env.OFFSITE_S3_ACCESS_KEY ||
    !env.OFFSITE_S3_SECRET_KEY ||
    !env.OFFSITE_BACKUP_PASSPHRASE
  ) {
    return null;
  }
  return {
    s3: {
      endpoint: env.OFFSITE_S3_ENDPOINT,
      region: env.OFFSITE_S3_REGION,
      accessKey: env.OFFSITE_S3_ACCESS_KEY,
      secretKey: env.OFFSITE_S3_SECRET_KEY,
      uriStyle: env.OFFSITE_S3_URI_STYLE,
    },
    bucket: env.OFFSITE_S3_BUCKET,
    passphrase: env.OFFSITE_BACKUP_PASSPHRASE,
  };
}

function uploadUrl(config: OffsiteConfig, key: string, now: Date) {
  return presignUrl(config.s3, {
    method: "PUT",
    bucket: config.bucket,
    key,
    expiresSeconds: UPLOAD_URL_TTL_SECONDS,
    now,
  });
}

// Queues tonight's copies: one command per server, with one presigned URL per database.
// An instance that already has a copy since the night started is skipped, so a rerun queues nothing.
export async function queueNightlyCopies(
  db: DbOrTx,
  input: {
    config: OffsiteConfig;
    now: Date;
    box?: SecretBox;
    // Tests limit a run to their own instances.
    instanceIds?: string[];
  },
) {
  const since = nightStart(input.now);
  let queued = 0;
  const targets = (await listCopyTargets(db)).filter(
    (target) =>
      input.instanceIds === undefined ||
      input.instanceIds.includes(target.instanceId),
  );
  for (const target of targets) {
    const [recent] = await db
      .select({ id: OffsiteCopy.id })
      .from(OffsiteCopy)
      .where(
        and(
          eq(OffsiteCopy.instanceId, target.instanceId),
          gte(OffsiteCopy.createdAt, since),
        ),
      )
      .limit(1);
    if (recent) continue;
    const dumps = target.databases.map((database) => ({
      database,
      key: appCopyKey(target.appServerId, database, input.now),
    }));
    await db.insert(OffsiteCopy).values(
      dumps.map((dump) => ({
        workspaceId: target.workspaceId,
        instanceId: target.instanceId,
        databaseName: dump.database,
        objectKey: dump.key,
        status: "queued" as const,
        createdAt: input.now,
      })),
    );
    await queueDumpUploads(
      db,
      {
        appServerId: target.appServerId,
        instanceId: target.instanceId,
        dumps: dumps.map((dump) => ({
          database: dump.database,
          url: uploadUrl(input.config, dump.key, input.now),
        })),
        passphrase: input.config.passphrase,
      },
      input.box,
    );
    queued += dumps.length;
  }
  return queued;
}

// The agent's answer to uploadPostgresDumps. A failed command fails every copy it carried.
export async function recordDumpResults(
  db: DbOrTx,
  input: {
    instanceId: string;
    ok: boolean;
    error: string | null;
    dumps: {
      database: string;
      ok: boolean;
      sizeBytes: number;
      error: string | null;
    }[];
    now: Date;
  },
) {
  const queued = and(
    eq(OffsiteCopy.instanceId, input.instanceId),
    eq(OffsiteCopy.status, "queued"),
  );
  if (!input.ok) {
    await db
      .update(OffsiteCopy)
      .set({
        status: "failed",
        error: (input.error ?? "The copy failed.").slice(0, 500),
        finishedAt: input.now,
      })
      .where(queued);
    return;
  }
  for (const dump of input.dumps) {
    await db
      .update(OffsiteCopy)
      .set(
        dump.ok
          ? {
              status: "uploaded",
              sizeBytes: dump.sizeBytes,
              finishedAt: input.now,
            }
          : {
              status: "failed",
              error: (dump.error ?? "The copy failed.").slice(0, 500),
              finishedAt: input.now,
            },
      )
      .where(and(queued, eq(OffsiteCopy.databaseName, dump.database)));
  }
}

// Queued copies whose server never answered, e.g. it was off all night.
export async function failStaleCopies(db: DbOrTx, now: Date) {
  const rows = await db
    .update(OffsiteCopy)
    .set({
      status: "failed",
      error: "The server did not answer. Is it running?",
      finishedAt: now,
    })
    .where(
      and(
        eq(OffsiteCopy.status, "queued"),
        lt(OffsiteCopy.createdAt, new Date(now.getTime() - STALE_COPY_MS)),
      ),
    )
    .returning({ id: OffsiteCopy.id });
  return rows.length;
}

export interface DokkrCopyDeps {
  // Writes an encrypted dump of Dokkr's own database. Returns its path and a cleanup.
  makeEncryptedDump: (
    passphrase: string,
  ) => Promise<{ path: string; cleanup: () => Promise<void> }>;
  putFile: (
    url: string,
    path: string,
  ) => Promise<{ status: number | null; sizeBytes: number }>;
}

// Copies Dokkr's own database (apps, settings, encrypted env values) once a night.
export async function copyDokkrDatabase(
  db: DbOrTx,
  input: { config: OffsiteConfig; now: Date },
  deps: DokkrCopyDeps,
) {
  const [recent] = await db
    .select({ id: OffsiteCopy.id })
    .from(OffsiteCopy)
    .where(
      and(
        isNull(OffsiteCopy.instanceId),
        isNull(OffsiteCopy.workspaceId),
        eq(OffsiteCopy.databaseName, DOKKR_DATABASE_NAME),
        gte(OffsiteCopy.createdAt, nightStart(input.now)),
      ),
    )
    .limit(1);
  if (recent) return null;
  const key = dokkrCopyKey(input.now);
  const [row] = await db
    .insert(OffsiteCopy)
    .values({
      databaseName: DOKKR_DATABASE_NAME,
      objectKey: key,
      status: "queued",
      createdAt: input.now,
    })
    .returning({ id: OffsiteCopy.id });
  if (!row) throw new Error("Offsite copy insert returned no row.");
  let result: {
    status: "uploaded" | "failed";
    sizeBytes: number | null;
    error: string | null;
  };
  try {
    const dump = await deps.makeEncryptedDump(input.config.passphrase);
    try {
      const uploaded = await deps.putFile(
        uploadUrl(input.config, key, input.now),
        dump.path,
      );
      result =
        uploaded.status !== null &&
        uploaded.status >= 200 &&
        uploaded.status < 300
          ? { status: "uploaded", sizeBytes: uploaded.sizeBytes, error: null }
          : {
              status: "failed",
              sizeBytes: null,
              error:
                uploaded.status === null
                  ? "The upload could not connect."
                  : `The upload answered ${uploaded.status}.`,
            };
    } finally {
      await dump.cleanup();
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    result = {
      status: "failed",
      sizeBytes: null,
      error: message
        .replaceAll(input.config.passphrase, "[redacted]")
        .slice(0, 500),
    };
  }
  await db
    .update(OffsiteCopy)
    .set({ ...result, finishedAt: new Date() })
    .where(eq(OffsiteCopy.id, row.id));
  return result;
}

// Per database of an instance: the newest copy that made it, and the newest attempt.
export async function latestCopies(
  db: DbOrTx,
  input: { workspaceId: string; instanceId: string; now: Date },
) {
  const rows = await db
    .select()
    .from(OffsiteCopy)
    .where(
      and(
        eq(OffsiteCopy.workspaceId, input.workspaceId),
        eq(OffsiteCopy.instanceId, input.instanceId),
        gte(
          OffsiteCopy.createdAt,
          new Date(input.now.getTime() - OFFSITE_RETENTION_DAYS * 86_400_000),
        ),
      ),
    )
    .orderBy(desc(OffsiteCopy.createdAt));
  const byDatabase = new Map<
    string,
    {
      database: string;
      lastUploadedAt: Date | null;
      sizeBytes: number | null;
      lastStatus: (typeof rows)[number]["status"];
      lastError: string | null;
      lastAt: Date;
      copiesKept: number;
    }
  >();
  for (const row of rows) {
    const entry = byDatabase.get(row.databaseName) ?? {
      database: row.databaseName,
      lastUploadedAt: null,
      sizeBytes: null,
      lastStatus: row.status,
      lastError: row.error,
      lastAt: row.createdAt,
      copiesKept: 0,
    };
    if (row.status === "uploaded") {
      entry.copiesKept += 1;
      if (entry.lastUploadedAt === null) {
        entry.lastUploadedAt = row.finishedAt ?? row.createdAt;
        entry.sizeBytes = row.sizeBytes;
      }
    }
    byDatabase.set(row.databaseName, entry);
  }
  return [...byDatabase.values()].sort((a, b) =>
    a.database.localeCompare(b.database),
  );
}

export type LatestCopy = Awaited<ReturnType<typeof latestCopies>>[number];

export async function latestDokkrCopy(db: DbOrTx) {
  const ownCopies = and(
    isNull(OffsiteCopy.instanceId),
    isNull(OffsiteCopy.workspaceId),
    eq(OffsiteCopy.databaseName, DOKKR_DATABASE_NAME),
  );
  const [[latest], [uploaded]] = await Promise.all([
    db
      .select()
      .from(OffsiteCopy)
      .where(ownCopies)
      .orderBy(desc(OffsiteCopy.createdAt))
      .limit(1),
    db
      .select()
      .from(OffsiteCopy)
      .where(and(ownCopies, eq(OffsiteCopy.status, "uploaded")))
      .orderBy(desc(OffsiteCopy.createdAt))
      .limit(1),
  ]);
  if (!latest) return null;
  return {
    lastStatus: latest.status,
    lastAt: latest.createdAt,
    lastError: latest.error,
    uploadedAt: uploaded?.createdAt ?? null,
    sizeBytes: uploaded?.sizeBytes ?? null,
    lockedUntil: uploaded
      ? new Date(
          uploaded.createdAt.getTime() + OFFSITE_RETENTION_DAYS * 86_400_000,
        )
      : null,
  };
}

const retentionStart = (now: Date) =>
  new Date(now.getTime() - OFFSITE_RETENTION_DAYS * 86_400_000);

// Queues tonight's folder copies: one uploadAppData command per server, with one presigned URL per
// app. An app with a row since the night started is skipped, so a rerun queues nothing. A server
// whose agent cannot parse the command gets skipped rows instead, so the app page says why.
export async function queueNightlyDataCopies(
  db: DbOrTx,
  input: {
    config: OffsiteConfig;
    now: Date;
    box?: SecretBox;
    // Tests limit a run to their own apps.
    appIds?: string[];
  },
) {
  const since = nightStart(input.now);
  const targets = (await listDataCopyTargets(db)).filter(
    (target) =>
      input.appIds === undefined || input.appIds.includes(target.appId),
  );
  const done =
    targets.length === 0
      ? new Set<string>()
      : new Set(
          (
            await db
              .select({ appId: OffsiteDataCopy.appId })
              .from(OffsiteDataCopy)
              .where(
                and(
                  inArray(
                    OffsiteDataCopy.appId,
                    targets.map((target) => target.appId),
                  ),
                  gte(OffsiteDataCopy.createdAt, since),
                ),
              )
          ).map((row) => row.appId),
        );
  const byServer = new Map<string, typeof targets>();
  for (const target of targets) {
    if (done.has(target.appId)) continue;
    byServer.set(target.appServerId, [
      ...(byServer.get(target.appServerId) ?? []),
      target,
    ]);
  }
  let queued = 0;
  for (const [appServerId, apps] of byServer) {
    const copies = apps.map((app) => ({
      ...app,
      key: dataCopyKey(appServerId, app.appSlug, input.now),
    }));
    const rows = (commandId: string | null) =>
      copies.map((copy) => ({
        workspaceId: copy.workspaceId,
        appId: copy.appId,
        appServerId,
        appSlug: copy.appSlug,
        commandId,
        objectKey: copy.key,
        createdAt: input.now,
      }));
    if ((apps[0]?.hostProtocol ?? 0) < DATA_COPY_HOST_PROTOCOL) {
      await db.insert(OffsiteDataCopy).values(
        rows(null).map((row) => ({
          ...row,
          status: "skipped" as const,
          error:
            "The server's agent is too old for folder copies. It updates itself after the next Soroi Deploy release.",
          finishedAt: input.now,
        })),
      );
      continue;
    }
    const { defaultSecretBox } =
      await import("~/features/databases/server/agent-commands");
    const command = await queueHostCommand(
      db,
      {
        appServerId,
        command: {
          type: "uploadAppData",
          copies: copies.map((copy) => ({
            appSlug: copy.appSlug,
            url: uploadUrl(input.config, copy.key, input.now),
          })),
          passphrase: input.config.passphrase,
          maxBytes: DATA_COPY_MAX_BYTES,
        },
      },
      input.box ?? (await defaultSecretBox()),
    );
    await db
      .insert(OffsiteDataCopy)
      .values(
        rows(command.id).map((row) => ({ ...row, status: "queued" as const })),
      );
    queued += copies.length;
  }
  return queued;
}

// The agent's answer to uploadAppData. Only queued rows of that command on that server change.
// A failed command, or an app the agent left out, fails its copy.
export async function recordDataCopyResults(
  db: DbOrTx,
  input: {
    commandId: string;
    appServerId: string;
    ok: boolean;
    error: string | null;
    output: unknown;
    now: Date;
  },
) {
  const queued = and(
    eq(OffsiteDataCopy.commandId, input.commandId),
    eq(OffsiteDataCopy.appServerId, input.appServerId),
    eq(OffsiteDataCopy.status, "queued"),
  );
  const parsed = hostCommandOutputSchema.safeParse(input.output);
  const output =
    parsed.success && parsed.data.kind === "appDataCopies" ? parsed.data : null;
  if (input.ok && output) {
    for (const copy of output.copies) {
      await db
        .update(OffsiteDataCopy)
        .set({
          status: copy.status,
          sizeBytes: copy.sizeBytes > 0 ? copy.sizeBytes : null,
          error: copy.error?.slice(0, 500) ?? null,
          finishedAt: input.now,
        })
        .where(and(queued, eq(OffsiteDataCopy.appSlug, copy.appSlug)));
    }
  }
  await db
    .update(OffsiteDataCopy)
    .set({
      status: "failed",
      error: (input.ok
        ? output
          ? "The server did not report this copy."
          : "The server sent an unreadable answer."
        : (input.error ?? "The copy failed.")
      ).slice(0, 500),
      finishedAt: input.now,
    })
    .where(queued);
}

// Queued folder copies whose server never answered, e.g. it was off all night.
export async function failStaleDataCopies(db: DbOrTx, now: Date) {
  const rows = await db
    .update(OffsiteDataCopy)
    .set({
      status: "failed",
      error: "The server did not answer. Is it running?",
      finishedAt: now,
    })
    .where(
      and(
        eq(OffsiteDataCopy.status, "queued"),
        lt(OffsiteDataCopy.createdAt, new Date(now.getTime() - STALE_COPY_MS)),
      ),
    )
    .returning({ id: OffsiteDataCopy.id });
  return rows.length;
}

// Failures older than this are not news. It keeps rows from before alerts out of the first one.
const ALERT_WINDOW_MS = 24 * 60 * 60 * 1000;

// One audit event, and so one alert, per job run that finds failed or skipped copies not alerted yet.
export async function reportFailedCopies(db: DbOrTx, now: Date) {
  const since = new Date(now.getTime() - ALERT_WINDOW_MS);
  const databases = await db
    .update(OffsiteCopy)
    .set({ alertedAt: now })
    .where(
      and(
        eq(OffsiteCopy.status, "failed"),
        isNull(OffsiteCopy.alertedAt),
        gte(OffsiteCopy.createdAt, since),
      ),
    )
    .returning({ name: OffsiteCopy.databaseName, error: OffsiteCopy.error });
  const folders = await db
    .update(OffsiteDataCopy)
    .set({ alertedAt: now })
    .where(
      and(
        inArray(OffsiteDataCopy.status, ["failed", "skipped"]),
        isNull(OffsiteDataCopy.alertedAt),
        gte(OffsiteDataCopy.createdAt, since),
      ),
    )
    .returning({ name: OffsiteDataCopy.appSlug, error: OffsiteDataCopy.error });
  const failed = [
    ...databases.map((row) => `database ${row.name}: ${row.error}`),
    ...folders.map((row) => `folder of ${row.name}: ${row.error}`),
  ];
  if (failed.length === 0) return 0;
  await recordEvent(db, {
    workspaceId: null,
    actor: SYSTEM_AUDIT_ACTOR,
    type: "offsite.copies_failed",
    subject: { type: "offsite_copy", id: null, label: "Nightly locked copies" },
    details: { failed: failed.length, copies: failed.slice(0, 10) },
  });
  return failed.length;
}

function lockedUntil(createdAt: Date) {
  return new Date(createdAt.getTime() + OFFSITE_RETENTION_DAYS * 86_400_000);
}

// One app's folder copies within the retention: the newest attempt and every copy still in the
// bucket, newest first. Object keys are not secret; reading one needs the bucket key.
export async function dataCopiesForApp(
  db: DbOrTx,
  input: { workspaceId: string; appId: string; now: Date },
) {
  const rows = await db
    .select({
      objectKey: OffsiteDataCopy.objectKey,
      status: OffsiteDataCopy.status,
      sizeBytes: OffsiteDataCopy.sizeBytes,
      error: OffsiteDataCopy.error,
      createdAt: OffsiteDataCopy.createdAt,
      finishedAt: OffsiteDataCopy.finishedAt,
    })
    .from(OffsiteDataCopy)
    .where(
      and(
        eq(OffsiteDataCopy.workspaceId, input.workspaceId),
        eq(OffsiteDataCopy.appId, input.appId),
        gte(OffsiteDataCopy.createdAt, retentionStart(input.now)),
      ),
    )
    .orderBy(desc(OffsiteDataCopy.createdAt));
  const [latest] = rows;
  return {
    latest: latest
      ? {
          status: latest.status,
          at: latest.createdAt,
          error: latest.error,
          sizeBytes: latest.sizeBytes,
        }
      : null,
    copies: rows
      .filter((row) => row.status === "uploaded")
      .map((row) => ({
        objectKey: row.objectKey,
        at: row.finishedAt ?? row.createdAt,
        sizeBytes: row.sizeBytes,
        lockedUntil: lockedUntil(row.createdAt),
      })),
  };
}

export type DataCopies = Awaited<ReturnType<typeof dataCopiesForApp>>;

// Every app of the workspace with folder copies in the retention window, for the MCP tool.
export async function listDataCopies(
  db: DbOrTx,
  input: { workspaceId: string; now: Date },
) {
  const rows = await db
    .select({
      appId: OffsiteDataCopy.appId,
      appSlug: OffsiteDataCopy.appSlug,
      objectKey: OffsiteDataCopy.objectKey,
      status: OffsiteDataCopy.status,
      sizeBytes: OffsiteDataCopy.sizeBytes,
      error: OffsiteDataCopy.error,
      createdAt: OffsiteDataCopy.createdAt,
    })
    .from(OffsiteDataCopy)
    .where(
      and(
        eq(OffsiteDataCopy.workspaceId, input.workspaceId),
        gte(OffsiteDataCopy.createdAt, retentionStart(input.now)),
      ),
    )
    .orderBy(desc(OffsiteDataCopy.createdAt));
  return rows.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
    lockedUntil:
      row.status === "uploaded"
        ? lockedUntil(row.createdAt).toISOString()
        : null,
  }));
}
