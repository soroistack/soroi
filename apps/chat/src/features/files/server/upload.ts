import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { and, eq, isNull, lt } from "drizzle-orm";
import { channel } from "~/features/channels/server/schema";
import { readableChannel } from "~/features/channels/server/service";
import {
  isImageType,
  MAX_FILE_SIZE,
  sniffImageType,
} from "~/features/files/file-kind";
import { attachment } from "~/features/files/server/schema";
import {
  ensureFileFolder,
  filePath,
  removeFiles,
} from "~/features/files/server/storage";
import { refuseBlocked } from "~/features/personal/server/blocks";
import { spaceActor } from "~/features/personal/server/space-actor";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// Files that were uploaded but never sent are removed after a day.
const ORPHAN_MS = 24 * 60 * 60 * 1000;

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

function dimension(value: string | null) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= 100_000
    ? number
    : null;
}

// No path parts and no control characters: the name goes into a download header.
function cleanFileName(header: string) {
  let decoded = "";
  try {
    decoded = decodeURIComponent(header);
  } catch {
    decoded = header;
  }
  const clean = [...decoded]
    .filter((char) => char.charCodeAt(0) >= 32 && char !== "/" && char !== "\\")
    .join("")
    .trim();
  return clean.slice(0, 200) || "file";
}

async function removeOrphans() {
  const rows = await db
    .delete(attachment)
    .where(
      and(
        isNull(attachment.messageId),
        lt(attachment.createdAt, new Date(Date.now() - ORPHAN_MS)),
      ),
    )
    .returning({ id: attachment.id });
  await removeFiles(rows.map((row) => row.id));
}

// One file per request, as the raw body. The name, the channel and an image's size come in headers,
// so the server streams the body to disk without parsing a form.
export async function receiveUpload(request: Request) {
  if (!(await auth.user())) return fail(401, "Sign in first.");
  if (!request.body) return fail(400, "The request has no file.");
  const declared = Number(request.headers.get("content-length"));
  if (declared > MAX_FILE_SIZE) return fail(413, "Files can be up to 50 MB.");

  const channelId = request.headers.get("x-channel-id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(channelId)) return fail(404, "No such channel.");
  // A personal chat needs no workspace, so the channel decides who the sender is.
  const [space] = await db
    .select({ workspaceId: channel.workspaceId })
    .from(channel)
    .where(eq(channel.id, channelId));
  const actor = space ? await spaceActor(auth, space.workspaceId) : null;
  if (!actor) return fail(404, "No such channel.");
  try {
    const { channel: room } = await readableChannel(db, actor, channelId);
    await refuseBlocked(db, actor, room);
    if (room.archivedAt) return fail(400, "The channel is archived.");
  } catch {
    return fail(404, "No such channel.");
  }

  const name = cleanFileName(request.headers.get("x-file-name") ?? "");
  const id = randomUUID();
  await ensureFileFolder(id);
  const temp = `${filePath(id)}.part`;
  let size = 0;
  let head = new Uint8Array(0);
  const counter = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      size += chunk.length;
      if (size > MAX_FILE_SIZE) return done(new Error("too-big"));
      if (head.length < 16)
        head = Uint8Array.from([
          ...head,
          ...chunk.subarray(0, 16 - head.length),
        ]);
      done(null, chunk);
    },
  });
  try {
    await pipeline(
      Readable.fromWeb(
        request.body as import("node:stream/web").ReadableStream<Uint8Array>,
      ),
      counter,
      createWriteStream(temp),
    );
  } catch (error) {
    await rm(temp, { force: true });
    if (error instanceof Error && error.message === "too-big")
      return fail(413, "Files can be up to 50 MB.");
    throw error;
  }
  if (size === 0) {
    await rm(temp, { force: true });
    return fail(400, `${name} is empty.`);
  }
  await rename(temp, filePath(id));

  const image = sniffImageType(head);
  const declaredType = (request.headers.get("content-type") ?? "")
    .split(";")[0]!
    .trim();
  const [row] = await db
    .insert(attachment)
    .values({
      id,
      workspaceId: actor.workspaceId,
      channelId,
      uploaderId: actor.userId,
      name,
      // A file that claims an image type the bytes do not show is kept as plain bytes.
      type:
        image ??
        (isImageType(declaredType) || !declaredType
          ? "application/octet-stream"
          : declaredType),
      size,
      width: image ? dimension(request.headers.get("x-width")) : null,
      height: image ? dimension(request.headers.get("x-height")) : null,
    })
    .returning();
  void removeOrphans().catch((error: unknown) =>
    console.error("Removing unsent files failed", error),
  );
  return Response.json({
    id: row!.id,
    name: row!.name,
    type: row!.type,
    size: row!.size,
    width: row!.width,
    height: row!.height,
  });
}
