import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import type { S3Config } from "~/providers/object-storage/s3";
import { and, desc, eq, gte, isNull, lt } from "drizzle-orm";
import {
  listCopyTargets,
  queueDumpUploads,
} from "~/features/app-databases/server/service";
import {
  appCopyKey,
  DOKKR_DATABASE_NAME,
  dokkrCopyKey,
  nightStart,
  OFFSITE_RETENTION_DAYS,
  STALE_COPY_MS,
  UPLOAD_URL_TTL_SECONDS,
} from "~/features/offsite-backups/offsite-backups";
import { OffsiteCopy } from "~/features/offsite-backups/server/schema";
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
