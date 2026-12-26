import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { rename, rm } from "node:fs/promises";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { listAttachable, openAttachable } from "@soroi/suite/attach-files";
import { and, eq, isNull, lt } from "drizzle-orm";
import { z } from "zod/v4";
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
import { isAdminRole } from "~/features/members/roles";
import { refuseBlocked } from "~/features/personal/server/blocks";
import { spaceActor } from "~/features/personal/server/space-actor";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// Files that were uploaded but never sent are removed after a day.
const ORPHAN_MS = 24 * 60 * 60 * 1000;
const TOO_BIG = "Files can be up to 50 MB.";

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

function dimension(value: string | number | null) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 && number <= 100_000
    ? number
    : null;
}

function decoded(header: string) {
  try {
    return decodeURIComponent(header);
  } catch {
    return header;
  }
}

// No path parts and no control characters: the name goes into a download header.
function cleanFileName(name: string) {
  const clean = [...name]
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

type Sender = { userId: string; workspaceId: string; isAdmin: boolean };

/** The signed-in person in the current workspace, or the answer for someone else. */
async function currentSender(): Promise<Sender | Response> {
  const user = await auth.user();
  if (!user) return fail(401, "Sign in first.");
  const current = await auth.workspaces.current();
  if (!current) return fail(403, "Pick a workspace first.");
  return {
    userId: user.id,
    workspaceId: current.workspace.id,
    isAdmin: isAdminRole(current.role),
  };
}

/** The signed-in person in the space of the channel: the current workspace or personal chats. */
async function senderTo(channelId: string): Promise<Sender | Response> {
  if (!(await auth.user())) return fail(401, "Sign in first.");
  if (!/^[0-9a-f-]{36}$/.test(channelId)) return fail(404, "No such channel.");
  const [room] = await db
    .select({ workspaceId: channel.workspaceId })
    .from(channel)
    .where(eq(channel.id, channelId));
  const actor = room ? await spaceActor(auth, room.workspaceId) : null;
  return actor ?? fail(404, "No such channel.");
}

/** The answer when the person cannot send files to the channel, or null. */
async function channelProblem(sender: Sender, channelId: string) {
  try {
    if (!/^[0-9a-f-]{36}$/.test(channelId)) throw new Error();
    const { channel: room } = await readableChannel(db, sender, channelId);
    await refuseBlocked(db, sender, room);
    return room.archivedAt ? fail(400, "The channel is archived.") : null;
  } catch {
    return fail(404, "No such channel.");
  }
}

type Incoming = {
  name: string;
  type: string;
  width: number | null;
  height: number | null;
  body: ReadableStream<Uint8Array>;
};

// Streams one file to disk and saves its row. The message that takes it comes later.
async function store(sender: Sender, channelId: string, file: Incoming) {
  const name = cleanFileName(file.name);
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
        file.body as import("node:stream/web").ReadableStream<Uint8Array>,
      ),
      counter,
      createWriteStream(temp),
    );
  } catch (error) {
    await rm(temp, { force: true });
    if (error instanceof Error && error.message === "too-big")
      return fail(413, TOO_BIG);
    throw error;
  }
  if (size === 0) {
    await rm(temp, { force: true });
    return fail(400, `${name} is empty.`);
  }
  await rename(temp, filePath(id));

  const image = sniffImageType(head);
  const declaredType = file.type.split(";")[0]!.trim();
  const [row] = await db
    .insert(attachment)
    .values({
      id,
      workspaceId: sender.workspaceId,
      channelId,
      uploaderId: sender.userId,
      name,
      // A file that claims an image type the bytes do not show is kept as plain bytes.
      type:
        image ??
        (isImageType(declaredType) || !declaredType
          ? "application/octet-stream"
          : declaredType),
      size,
      width: image ? file.width : null,
      height: image ? file.height : null,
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

// One file per request, as the raw body. The name, the channel and an image's size come in headers,
// so the server streams the body to disk without parsing a form.
export async function receiveUpload(request: Request) {
  const channelId = request.headers.get("x-channel-id") ?? "";
  const sender = await senderTo(channelId);
  if (sender instanceof Response) return sender;
  if (!request.body) return fail(400, "The request has no file.");
  if (Number(request.headers.get("content-length")) > MAX_FILE_SIZE)
    return fail(413, TOO_BIG);
  const problem = await channelProblem(sender, channelId);
  if (problem) return problem;
  return store(sender, channelId, {
    name: decoded(request.headers.get("x-file-name") ?? ""),
    type: request.headers.get("content-type") ?? "",
    width: dimension(request.headers.get("x-width")),
    height: dimension(request.headers.get("x-height")),
    body: request.body,
  });
}

/** What the person can pick in Soroi Files, in the current workspace. */
export async function listFromFiles(request: Request) {
  const sender = await currentSender();
  if (sender instanceof Response) return sender;
  return listAttachable(request, sender.workspaceId);
}

const COPY = z.object({
  fileId: z.uuid(),
  channelId: z.uuid(),
  width: z.number().nullable(),
  height: z.number().nullable(),
});

// Copies one file from Soroi Files, which checks that the person may open it in this workspace.
// The copy is stored like an upload, so it waits for its message the same way.
export async function copyFromFiles(request: Request) {
  const sender = await currentSender();
  if (sender instanceof Response) return sender;
  const input = COPY.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, "Pick a file.");
  const { fileId, channelId, width, height } = input.data;
  const problem = await channelProblem(sender, channelId);
  if (problem) return problem;

  const found = await openAttachable(request, sender.workspaceId, fileId);
  if (found instanceof Response) return found;
  if (found.size > MAX_FILE_SIZE) {
    await found.body.cancel();
    return fail(413, TOO_BIG);
  }
  return store(sender, channelId, {
    name: found.name,
    type: found.type,
    width: dimension(width),
    height: dimension(height),
    body: found.body,
  });
}
