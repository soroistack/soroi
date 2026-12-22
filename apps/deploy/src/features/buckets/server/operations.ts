import type { BucketDeps } from "~/features/buckets/server/service";
import type { Actor } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { getOwnedApp, queueEnvRestart } from "~/features/apps/server/service";
import {
  appBucketPrefix,
  attachBucketInput,
  bucketEnvKeys,
  bucketLocationLabel,
  createBucketInput,
  deleteBucketInput,
  detachBucketInput,
} from "~/features/buckets/buckets";
import { AppBucket, Bucket } from "~/features/buckets/server/schema";
import {
  appsUsingBucket,
  assertBucketsAllowed,
  findAppBucket,
  countAllBuckets,
  findBucketByName,
  getOwnedBucket,
  requireStorage,
} from "~/features/buckets/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";

// Soroi Deploy cannot quote Object Storage, so the plan names the fee instead of calling it free.
const FIRST_BUCKET_LINE =
  "Starts the Object Storage base fee: app storage has no bucket yet. It is billed by its own price list while any bucket exists, also when the bucket stays empty";
const MORE_BUCKETS_LINE =
  "No new base fee: app storage already has a bucket. Storage and traffic over the included amount are billed by the Object Storage price list";

const SHARED_KEYS_LINE =
  "The app's keys open every bucket in app storage. Folders keep apps apart by convention, not by access rules";

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

function conflict(message: string) {
  return new TRPCError({ code: "CONFLICT", message });
}

function userOf(actor: Actor) {
  return actor.type === "system" ? null : actor.userId;
}

function bucketSubject(bucket: { id?: string; name: string }) {
  return { type: "bucket" as const, id: bucket.id ?? null, label: bucket.name };
}

function appSubject(app: { id: string; name: string }) {
  return { type: "app" as const, id: app.id, label: app.name };
}

async function assertNameFree(db: DbOrTx, name: string) {
  if (await findBucketByName(db, name)) {
    throw conflict(`The bucket name "${name}" is taken. Choose another.`);
  }
}

function restartLine(app: {
  name: string;
  currentDeploymentId: string | null;
}) {
  return app.currentDeploymentId
    ? `Restart app "${app.name}" with its current version to apply it`
    : "Takes effect with the app's first deploy";
}

async function restartApp(
  db: DbOrTx,
  input: { appId: string; actor: Actor; planId: string },
  deps: BucketDeps,
) {
  const box = await (
    deps.secretBox ??
    (async () =>
      (await import("~/features/databases/server/service")).defaultSecretBox())
  )();
  const restart = await queueEnvRestart(
    db,
    { appId: input.appId, userId: userOf(input.actor), planId: input.planId },
    { box, now: (deps.now ?? (() => new Date()))() },
  );
  return restart?.deployment?.id ?? null;
}

// Tests pass deps with the fake Object Storage. The registry uses the defaults.
export function createBucketOperations(deps: BucketDeps = {}) {
  const create = defineOperation({
    name: "bucket.create",
    description:
      "Creates a private Object Storage bucket (S3-compatible) in fsn1, nbg1 or hel1. Attach it to apps with app_bucket_attach. Object Storage is billed separately.",
    input: createBucketInput,
    plan: async ({ db, actor }, input) => {
      await assertBucketsAllowed(actor);
      await requireStorage(deps);
      await assertNameFree(db, input.name);
      const first = (await countAllBuckets(db)) === 0;
      return {
        summary: `Create bucket "${input.name}"`,
        effects: [
          `Create the private bucket "${input.name}" in ${bucketLocationLabel(input.location)}`,
          "Nothing in it is public. Apps reach it with S3 keys after you attach it",
          first ? FIRST_BUCKET_LINE : MORE_BUCKETS_LINE,
        ],
        destructive: false,
        paid: true,
        cost: first ? { ...FREE, billedSeparately: true } : FREE,
        subject: bucketSubject(input),
      };
    },
    execute: async ({ db, actor, workspace }, input) => {
      await assertBucketsAllowed(actor);
      const { storage } = await requireStorage(deps);
      await assertNameFree(db, input.name);
      const created = await storage.createBucket(input.name, input.location);
      // "owned" means the project has it, perhaps for another workspace. Dokkr never claims it.
      if (!created.ok) {
        throw conflict(
          created.reason === "full"
            ? `${bucketLocationLabel(input.location)} has no room for new buckets right now. Pick another location or try again later.`
            : `The bucket name "${input.name}" is taken. Choose another.`,
        );
      }
      const [row] = await db
        .insert(Bucket)
        .values({
          workspaceId: workspace.id,
          name: input.name,
          location: input.location,
        })
        .returning();
      if (!row) throw new Error("Bucket insert returned no row.");
      return { id: row.id, name: row.name, location: row.location };
    },
  });

  async function deleteChecks(db: DbOrTx, workspaceId: string, id: string) {
    const bucket = await getOwnedBucket(db, workspaceId, id);
    const apps = await appsUsingBucket(db, workspaceId, bucket.id);
    if (apps.length > 0) {
      throw refuse(
        `Bucket "${bucket.name}" is attached to ${apps.map((app) => `"${app.name}"`).join(", ")}. Detach it first.`,
      );
    }
    const { storage } = await requireStorage(deps);
    const hasObjects = await storage.hasObjects(bucket.name, bucket.location);
    if (hasObjects) {
      throw refuse(
        `Bucket "${bucket.name}" is not empty. Delete its files first, then delete the bucket.`,
      );
    }
    return { bucket, storage, gone: hasObjects === null };
  }

  const remove = defineOperation({
    name: "bucket.delete",
    description:
      "Deletes an empty Object Storage bucket. Refused while the bucket has files or is attached to an app.",
    input: deleteBucketInput,
    plan: async ({ db, actor, workspace }, input) => {
      await assertBucketsAllowed(actor);
      const { bucket, gone } = await deleteChecks(db, workspace.id, input.id);
      return {
        summary: `Delete bucket "${bucket.name}"`,
        effects: gone
          ? [
              `Bucket "${bucket.name}" is already gone from Object Storage. Soroi Deploy forgets it`,
            ]
          : [
              `Delete the empty bucket "${bucket.name}" in ${bucketLocationLabel(bucket.location)}`,
              "Someone else may take the name afterwards",
            ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: bucketSubject(bucket),
      };
    },
    execute: async ({ db, actor, workspace }, input) => {
      await assertBucketsAllowed(actor);
      const { bucket, storage } = await deleteChecks(
        db,
        workspace.id,
        input.id,
      );
      const deleted = await storage.deleteBucket(bucket.name, bucket.location);
      if (!deleted.ok && deleted.reason === "not_empty") {
        throw refuse(
          `Bucket "${bucket.name}" is not empty. Delete its files first.`,
        );
      }
      await db.delete(Bucket).where(eq(Bucket.id, bucket.id));
      return { id: bucket.id, name: bucket.name };
    },
  });

  async function attachChecks(
    db: DbOrTx,
    workspaceId: string,
    input: { appId: string; bucketId: string; ownFolder: boolean },
  ) {
    const app = await getOwnedApp(db, workspaceId, input.appId);
    const bucket = await getOwnedBucket(db, workspaceId, input.bucketId);
    await requireStorage(deps);
    const current = await findAppBucket(db, app.id);
    if (current) {
      throw conflict(
        `App "${app.name}" already uses bucket "${current.name}". Detach it first.`,
      );
    }
    const prefix = input.ownFolder ? appBucketPrefix(app.slug) : null;
    return { app, bucket, prefix };
  }

  const attach = defineOperation({
    name: "app.bucket_attach",
    description:
      "Gives an app an Object Storage bucket: at each deploy Soroi Deploy sets S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_PREFIX (with ownFolder, the default: apps/<app>/), S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and the matching AWS_* variables. The app's own variables with the same names win. One bucket per app; many apps may share a bucket. A live app restarts to get it. Free.",
    input: attachBucketInput,
    plan: async ({ db, actor, workspace }, input) => {
      await assertBucketsAllowed(actor);
      const { app, bucket, prefix } = await attachChecks(
        db,
        workspace.id,
        input,
      );
      return {
        summary: `Attach bucket "${bucket.name}" to app "${app.name}"`,
        effects: [
          prefix
            ? `Give app "${app.name}" its own folder ${prefix} in bucket "${bucket.name}" (${bucket.location})`
            : `Give app "${app.name}" the whole bucket "${bucket.name}" (${bucket.location})`,
          `Set ${bucketEnvKeys(prefix).join(", ")} at each deploy. The app's own variables with the same names win`,
          SHARED_KEYS_LINE,
          restartLine(app),
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: appSubject(app),
      };
    },
    execute: async (ctx, input) => {
      const { db, actor, workspace } = ctx;
      await assertBucketsAllowed(actor);
      const { app, bucket, prefix } = await attachChecks(
        db,
        workspace.id,
        input,
      );
      await db
        .insert(AppBucket)
        .values({ appId: app.id, bucketId: bucket.id, prefix });
      const restartDeploymentId = await restartApp(
        db,
        { appId: app.id, actor, planId: ctx.planId },
        deps,
      );
      return {
        appId: app.id,
        bucket: bucket.name,
        prefix,
        envKeys: bucketEnvKeys(prefix),
        restartDeploymentId,
      };
    },
  });

  const detach = defineOperation({
    name: "app.bucket_detach",
    description:
      "Takes an app's Object Storage bucket away: its S3_* and AWS_* bucket variables go away with the next deploy. Files in the bucket stay. A live app restarts. Free.",
    input: detachBucketInput,
    plan: async ({ db, actor, workspace }, input) => {
      await assertBucketsAllowed(actor);
      const app = await getOwnedApp(db, workspace.id, input.appId);
      const current = await findAppBucket(db, app.id);
      if (!current) throw refuse(`App "${app.name}" has no bucket.`);
      return {
        summary: `Detach bucket "${current.name}" from app "${app.name}"`,
        effects: [
          `Stop setting ${bucketEnvKeys(current.prefix).join(", ")} for app "${app.name}"`,
          `Files in bucket "${current.name}" stay`,
          restartLine(app),
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: appSubject(app),
      };
    },
    execute: async (ctx, input) => {
      const { db, actor, workspace } = ctx;
      await assertBucketsAllowed(actor);
      const app = await getOwnedApp(db, workspace.id, input.appId);
      const current = await findAppBucket(db, app.id);
      if (!current) throw refuse(`App "${app.name}" has no bucket.`);
      await db.delete(AppBucket).where(eq(AppBucket.id, current.id));
      const restartDeploymentId = await restartApp(
        db,
        { appId: app.id, actor, planId: ctx.planId },
        deps,
      );
      return { appId: app.id, bucket: current.name, restartDeploymentId };
    },
  });

  return { create, remove, attach, detach };
}

export const bucketOperations = createBucketOperations();
