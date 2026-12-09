import { writeFile } from "node:fs/promises";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { EMOJI_NAME, MAX_EMOJI_SIZE } from "~/features/emojis/emoji-name";
import { emoji } from "~/features/emojis/server/schema";
import { sniffImageType } from "~/features/files/file-kind";
import {
  ensureFileFolder,
  filePath,
  removeFiles,
} from "~/features/files/server/storage";
import { publish } from "~/features/live/server/live-bus";

export type EmojiView = {
  id: string;
  name: string;
  creatorId: string;
  createdAt: Date;
};

export async function listEmojis(
  db: DbOrTx,
  workspaceId: string,
): Promise<EmojiView[]> {
  return db
    .select({
      id: emoji.id,
      name: emoji.name,
      creatorId: emoji.creatorId,
      createdAt: emoji.createdAt,
    })
    .from(emoji)
    .where(eq(emoji.workspaceId, workspaceId))
    .orderBy(asc(emoji.name));
}

export async function emojiExists(
  db: DbOrTx,
  workspaceId: string,
  name: string,
) {
  const [row] = await db
    .select({ id: emoji.id })
    .from(emoji)
    .where(and(eq(emoji.workspaceId, workspaceId), eq(emoji.name, name)));
  return Boolean(row);
}

function fail(
  message: string,
  code: "BAD_REQUEST" | "CONFLICT" = "BAD_REQUEST",
) {
  return new TRPCError({ code, message });
}

/** Saves an uploaded image as a workspace emoji. Only PNG, GIF and WebP bytes count, not the declared type. */
export async function addEmoji(
  db: Db,
  actor: Actor,
  input: { name: string; bytes: Uint8Array },
): Promise<EmojiView> {
  const name = input.name.trim().replace(/^:|:$/g, "").toLowerCase();
  if (!EMOJI_NAME.test(name))
    throw fail(
      "A name has 2 to 32 characters: lowercase letters, digits, _, + and -.",
    );
  if (input.bytes.length === 0) throw fail("The file is empty.");
  if (input.bytes.length > MAX_EMOJI_SIZE)
    throw fail(`:${name}: is bigger than 256 KB.`);
  const type = sniffImageType(input.bytes.subarray(0, 16));
  if (!type || type === "image/jpeg")
    throw fail(`:${name}: is not a PNG, GIF or WebP image.`);
  if (await emojiExists(db, actor.workspaceId, name))
    throw fail(`:${name}: is taken.`, "CONFLICT");

  const id = crypto.randomUUID();
  await ensureFileFolder(id);
  await writeFile(filePath(id), input.bytes);
  const [row] = await db
    .insert(emoji)
    .values({
      id,
      workspaceId: actor.workspaceId,
      name,
      type,
      size: input.bytes.length,
      creatorId: actor.userId,
    })
    .onConflictDoNothing()
    .returning();
  if (!row) {
    // Someone took the name between the check and the insert.
    await removeFiles([id]);
    throw fail(`:${name}: is taken.`, "CONFLICT");
  }
  publish({
    workspaceId: actor.workspaceId,
    channelId: "",
    audience: null,
    kind: "emoji",
  });
  return {
    id: row.id,
    name: row.name,
    creatorId: row.creatorId,
    createdAt: row.createdAt,
  };
}

/**
 * Deletes an emoji. Its uploader, owners and admins may do it.
 * Messages keep the :name: text and reactions keep their ":name:" chip.
 */
export async function deleteEmoji(db: Db, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(emoji)
    .where(and(eq(emoji.id, id), eq(emoji.workspaceId, actor.workspaceId)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such emoji." });
  if (row.creatorId !== actor.userId && !actor.isAdmin)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only its uploader or an admin can delete an emoji.",
    });
  await db.delete(emoji).where(eq(emoji.id, row.id));
  await removeFiles([row.id]);
  publish({
    workspaceId: actor.workspaceId,
    channelId: "",
    audience: null,
    kind: "emoji",
  });
}
