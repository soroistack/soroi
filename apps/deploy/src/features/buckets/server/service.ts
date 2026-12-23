import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { Actor } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import type {
  ObjectStorage,
  ObjectStorageKeys,
} from "~/providers/object-storage/app-storage";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, inArray } from "drizzle-orm";
import { includesPlatformOwner } from "~/features/accounts/server/service";
import { listAppNames } from "~/features/apps/server/service";
import {
  appBucketPrefix,
  bucketEnv,
  bucketEnvKeys,
} from "~/features/buckets/buckets";
import { appBucketCredentials } from "~/features/buckets/server/credentials";
import { AppBucket, Bucket } from "~/features/buckets/server/schema";
import { listMemberUserIds } from "~/features/workspaces/server/service";
import {
  createObjectStorage,
  objectStorageEndpoint,
} from "~/providers/object-storage/app-storage";

// Tests pass their own keys, a storage pointed at the fake and a test secret box.
export interface BucketDeps {
  credentials?: () => Promise<ObjectStorageKeys | null>;
  storage?: (keys: ObjectStorageKeys) => ObjectStorage;
  secretBox?: () => Promise<SecretBox>;
  now?: () => Date;
}

export type BucketRow = typeof Bucket.$inferSelect;

export const BUCKETS_OFF_MESSAGE =
  "App storage is not set up on this Soroi Deploy. The operator sets APP_BUCKETS_S3_ACCESS_KEY and APP_BUCKETS_S3_SECRET_KEY.";

export function bucketsNotAvailable() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Buckets are not available on this Soroi Deploy.",
  });
}

// The APP_BUCKETS_S3_* keys open every bucket in their project, so they may serve only one tenant.
export function bucketsAllowedForUser(userId: string) {
  return includesPlatformOwner([userId]);
}

export async function bucketsAllowedForWorkspace(workspaceId: string) {
  return includesPlatformOwner(await listMemberUserIds(workspaceId));
}

export async function assertBucketsAllowed(actor: Actor) {
  if (actor.type === "system" || !(await bucketsAllowedForUser(actor.userId))) {
    throw bucketsNotAvailable();
  }
}

export async function loadStorage(deps: BucketDeps) {
  const keys = await (deps.credentials ?? appBucketCredentials)();
  if (!keys) return null;
  return { keys, storage: (deps.storage ?? createObjectStorage)(keys) };
}

export async function requireStorage(deps: BucketDeps) {
  const loaded = await loadStorage(deps);
  if (!loaded) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: BUCKETS_OFF_MESSAGE,
    });
  }
  return loaded;
}

export async function findBucketByName(db: DbOrTx, name: string) {
  const [row] = await db
    .select({ id: Bucket.id, workspaceId: Bucket.workspaceId })
    .from(Bucket)
    .where(eq(Bucket.name, name));
  return row ?? null;
}

export async function getOwnedBucket(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(Bucket)
    .where(and(eq(Bucket.id, id), eq(Bucket.workspaceId, workspaceId)));
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Bucket not found." });
  }
  return row;
}

// Apps that are not deleted and use the bucket, with their folder.
export async function appsUsingBucket(
  db: DbOrTx,
  workspaceId: string,
  bucketId: string,
) {
  const rows = await db
    .select({ appId: AppBucket.appId, prefix: AppBucket.prefix })
    .from(AppBucket)
    .where(eq(AppBucket.bucketId, bucketId));
  const names = new Map(
    (await listAppNames(db, workspaceId)).map((app) => [app.id, app.name]),
  );
  return rows.flatMap((row) => {
    const name = names.get(row.appId);
    return name ? [{ id: row.appId, name, prefix: row.prefix }] : [];
  });
}

export async function findAppBucket(db: DbOrTx, appId: string) {
  const [row] = await db
    .select({
      id: AppBucket.id,
      prefix: AppBucket.prefix,
      bucketId: Bucket.id,
      name: Bucket.name,
      location: Bucket.location,
      workspaceId: Bucket.workspaceId,
    })
    .from(AppBucket)
    .innerJoin(Bucket, eq(Bucket.id, AppBucket.bucketId))
    .where(eq(AppBucket.appId, appId));
  return row ?? null;
}

// All app buckets share one storage project. Its base fee starts with the first bucket.
export async function countAllBuckets(db: DbOrTx) {
  const [row] = await db.select({ count: count() }).from(Bucket);
  return row?.count ?? 0;
}

// The Buckets page. Rows come from the table; the S3 listing only says whether each bucket still exists.
export async function countWorkspaceBuckets(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select({ count: count() })
    .from(Bucket)
    .where(eq(Bucket.workspaceId, workspaceId));
  return row?.count ?? 0;
}

export async function listWorkspaceBuckets(
  db: DbOrTx,
  workspaceId: string,
  deps: BucketDeps = {},
) {
  const rows = await db
    .select()
    .from(Bucket)
    .where(eq(Bucket.workspaceId, workspaceId))
    .orderBy(asc(Bucket.name));
  const loaded = await loadStorage(deps);
  const attachments =
    rows.length === 0
      ? []
      : await db
          .select({
            appId: AppBucket.appId,
            bucketId: AppBucket.bucketId,
            prefix: AppBucket.prefix,
          })
          .from(AppBucket)
          .where(
            inArray(
              AppBucket.bucketId,
              rows.map((row) => row.id),
            ),
          );
  const names = new Map(
    (await listAppNames(db, workspaceId)).map((app) => [app.id, app.name]),
  );
  let present: Map<string, Set<string>> | null = null;
  let storageError: string | null = null;
  if (loaded && rows.length > 0) {
    try {
      present = new Map();
      for (const location of new Set(rows.map((row) => row.location))) {
        present.set(
          location,
          new Set(await loaded.storage.listBuckets(location)),
        );
      }
    } catch (error) {
      console.warn("Listing app buckets failed.", error);
      present = null;
      storageError =
        "Soroi Deploy could not reach Object Storage. The list shows what Soroi Deploy knows.";
    }
  }
  return {
    enabled: loaded !== null,
    storageError,
    buckets: rows.map((row) => ({
      id: row.id,
      name: row.name,
      location: row.location,
      createdAt: row.createdAt,
      exists: present
        ? (present.get(row.location)?.has(row.name) ?? false)
        : null,
      apps: attachments.flatMap((attachment) => {
        const name = names.get(attachment.appId);
        return attachment.bucketId === row.id && name
          ? [{ id: attachment.appId, name, prefix: attachment.prefix }]
          : [];
      }),
    })),
  };
}

// The app's bucket card. Database only, so it never waits on Object Storage.
export async function getAppBucketView(
  db: DbOrTx,
  workspaceId: string,
  app: { id: string; slug: string },
  deps: BucketDeps = {},
) {
  const [attachment, buckets, keys] = await Promise.all([
    findAppBucket(db, app.id),
    db
      .select({ id: Bucket.id, name: Bucket.name, location: Bucket.location })
      .from(Bucket)
      .where(eq(Bucket.workspaceId, workspaceId))
      .orderBy(asc(Bucket.name)),
    (deps.credentials ?? appBucketCredentials)(),
  ]);
  return {
    enabled: keys !== null,
    ownFolderPrefix: appBucketPrefix(app.slug),
    buckets,
    attachment: attachment
      ? {
          bucketId: attachment.bucketId,
          name: attachment.name,
          location: attachment.location,
          prefix: attachment.prefix,
          envKeys: bucketEnvKeys(attachment.prefix),
        }
      : null,
  };
}

// The S3 variables a deploy adds. Built at deploy time, so new keys apply on the next deploy.
// Empty without an attachment, without keys, or for a workspace the platform owner is not in.
export async function appBucketEnv(
  db: DbOrTx,
  app: { id: string; workspaceId: string },
  deps: BucketDeps = {},
): Promise<Record<string, string>> {
  const attachment = await findAppBucket(db, app.id);
  if (!attachment || attachment.workspaceId !== app.workspaceId) return {};
  if (!(await bucketsAllowedForWorkspace(app.workspaceId))) return {};
  const keys = await (deps.credentials ?? appBucketCredentials)();
  if (!keys) return {};
  return bucketEnv({
    endpoint: objectStorageEndpoint(attachment.location, keys.devEndpoint),
    location: attachment.location,
    bucket: attachment.name,
    prefix: attachment.prefix,
    accessKey: keys.accessKey,
    secretKey: keys.secretKey,
  });
}
