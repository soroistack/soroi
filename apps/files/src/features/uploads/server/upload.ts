import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/nodes/server/access";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, sql } from "drizzle-orm";
import { formatBytes, mimeFor } from "~/features/nodes/file-types";
import { requireAccess } from "~/features/nodes/server/access";
import { node } from "~/features/nodes/server/schema";
import { actorId, cleanName, placeIn } from "~/features/nodes/server/service";
import { blobStore } from "~/features/storage/server/blob-store";
import { env } from "~/platform/env";

export function limits() {
  return {
    maxFileBytes: env.FILES_MAX_FILE_MB * 1024 * 1024,
    quotaBytes: Math.round(env.FILES_WORKSPACE_QUOTA_GB * 1024 ** 3),
  };
}

/** Bytes the workspace keeps, trash included: the trash still takes room until it is emptied. */
export async function usedBytes(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select({ used: sql<string>`coalesce(sum(${node.size}), 0)` })
    .from(node)
    .where(and(eq(node.workspaceId, workspaceId), eq(node.kind, "file")));
  return Number(row?.used ?? 0);
}

export async function usage(db: DbOrTx, workspaceId: string) {
  return { usedBytes: await usedBytes(db, workspaceId), ...limits() };
}

// Marks the quota error, so WebDAV can answer 507 and the desktop shows "No space left".
export class NoRoomError extends Error {}

function tooBig(message: string, cause?: Error): never {
  throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message, cause });
}

// Checked before the first byte is read. Two uploads at the same moment can pass together and
// go over by one file; the next upload is refused.
async function checkRoom(
  db: DbOrTx,
  workspaceId: string,
  size: number,
  freed = 0,
) {
  const { maxFileBytes, quotaBytes } = limits();
  if (size > maxFileBytes)
    tooBig(`Files can be up to ${formatBytes(maxFileBytes)}.`);
  const used = (await usedBytes(db, workspaceId)) - freed;
  if (used + size > quotaBytes)
    tooBig(
      `The workspace has no room for this file: ${formatBytes(used)} of ${formatBytes(quotaBytes)} used. Empty the trash or delete files.`,
      new NoRoomError(),
    );
  if (env.FILES_TOTAL_QUOTA_GB === undefined) return;
  const [all] = await db
    .select({ used: sql<string>`coalesce(sum(${node.size}), 0)` })
    .from(node);
  const total = Number(all?.used ?? 0) - freed + size;
  if (total > env.FILES_TOTAL_QUOTA_GB * 1024 ** 3) {
    console.error("Files is full: FILES_TOTAL_QUOTA_GB is reached.");
    tooBig(
      "Soroi Files has no room for new files right now. Try again later.",
      new NoRoomError(),
    );
  }
}

export type UploadInput = {
  parentId: string | null;
  name: string;
  declaredType: string;
  size: number;
  body: ReadableStream<Uint8Array>;
};

/** Streams one upload into storage and adds it to the folder. */
export async function addFile(db: DbOrTx, actor: Actor, input: UploadInput) {
  const name = cleanName(input.name);
  const place = await placeIn(db, actor, input.parentId);
  await checkRoom(db, place.workspaceId, input.size);
  const blobKey = `${place.workspaceId}/${randomUUID()}`;
  await blobStore().put(blobKey, input.body, input.size);
  const by = actorId(actor, place.ownerId);
  try {
    const [created] = await db
      .insert(node)
      .values({
        ...place,
        kind: "file",
        name,
        mime: mimeFor(name, input.declaredType),
        size: input.size,
        blobKey,
        createdBy: by,
        updatedBy: by,
      })
      .returning({ id: node.id, name: node.name, size: node.size });
    return created!;
  } catch (error) {
    await blobStore().remove(blobKey);
    throw error;
  }
}

/** Puts a new version in place of a file. The old version is deleted. */
export async function replaceFile(
  db: DbOrTx,
  actor: Actor,
  input: Omit<UploadInput, "parentId" | "name"> & { id: string },
) {
  const access = await requireAccess(db, actor, input.id, "edit");
  const current = access.chain[0]!;
  if (current.kind !== "file")
    throw new TRPCError({ code: "BAD_REQUEST", message: "Pick a file." });
  const [old] = await db
    .select({ blobKey: node.blobKey, size: node.size })
    .from(node)
    .where(eq(node.id, input.id));
  await checkRoom(db, current.workspaceId, input.size, old?.size ?? 0);
  const blobKey = `${current.workspaceId}/${randomUUID()}`;
  await blobStore().put(blobKey, input.body, input.size);
  await db
    .update(node)
    .set({
      blobKey,
      size: input.size,
      mime: mimeFor(current.name, input.declaredType),
      updatedAt: new Date(),
      updatedBy: actorId(actor, current.ownerId),
    })
    .where(eq(node.id, input.id));
  if (old?.blobKey)
    await blobStore()
      .remove(old.blobKey)
      .catch((error: unknown) => console.error("Could not delete", error));
  return { id: input.id, size: input.size };
}
