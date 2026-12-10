import { randomUUID } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { getDocumentProxy } from "unpdf";
import { formatBytes, pdfName } from "~/features/pdfs/pdf-names";
import { pdfFile } from "~/features/pdfs/server/schema";
import { blobStore } from "~/features/storage/server/blob-store";
import { env } from "~/platform/env";

/** A person working in a workspace: a member in the browser, or their agent over MCP. */
export type Actor = { userId: string; workspaceId: string };

export type PdfRow = typeof pdfFile.$inferSelect;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string) => UUID.test(value);

function notFound(): never {
  throw new TRPCError({
    code: "NOT_FOUND",
    message: "There is no such PDF in this workspace.",
  });
}

function badRequest(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

function conflict(): never {
  throw new TRPCError({
    code: "CONFLICT",
    message: "This PDF changed on the server since you opened it.",
  });
}

export function limits() {
  return {
    maxFileBytes: Math.round(env.PDF_MAX_FILE_MB * 1024 * 1024),
    quotaBytes: Math.round(env.PDF_WORKSPACE_QUOTA_GB * 1024 ** 3),
  };
}

export async function usedBytes(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select({ used: sql<string>`coalesce(sum(${pdfFile.size}), 0)` })
    .from(pdfFile)
    .where(eq(pdfFile.workspaceId, workspaceId));
  return Number(row?.used ?? 0);
}

export async function usage(db: DbOrTx, workspaceId: string) {
  return { usedBytes: await usedBytes(db, workspaceId), ...limits() };
}

/** Refuses a file over the size limit before any byte is read. */
export function checkSize(size: number) {
  const { maxFileBytes } = limits();
  if (size > maxFileBytes)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: `PDFs can be up to ${formatBytes(maxFileBytes)}.`,
    });
}

async function checkRoom(
  db: DbOrTx,
  workspaceId: string,
  size: number,
  freed = 0,
) {
  checkSize(size);
  const { quotaBytes } = limits();
  const used = (await usedBytes(db, workspaceId)) - freed;
  if (used + size > quotaBytes)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: `The workspace has no room for this PDF: ${formatBytes(used)} of ${formatBytes(quotaBytes)} used. Delete PDFs you no longer need.`,
    });
}

/** The page count, or an error for people when the bytes are not a PDF that opens. */
export async function countPages(bytes: Uint8Array) {
  const head = new TextDecoder().decode(bytes.subarray(0, 1024));
  if (!head.includes("%PDF-")) badRequest("This file is not a PDF.");
  try {
    // pdf.js takes over the buffer it gets, so it gets a copy.
    const doc = await getDocumentProxy(bytes.slice());
    const count = doc.numPages;
    await doc.loadingTask.destroy();
    return count;
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException")
      badRequest(
        "This PDF needs a password to open. Remove the password and upload it again.",
      );
    badRequest("This PDF is damaged and does not open.");
  }
}

export async function listPdfs(db: DbOrTx, workspaceId: string, query = "") {
  const words = query.trim();
  return db
    .select({
      id: pdfFile.id,
      name: pdfFile.name,
      size: pdfFile.size,
      pageCount: pdfFile.pageCount,
      updatedAt: pdfFile.updatedAt,
    })
    .from(pdfFile)
    .where(
      and(
        eq(pdfFile.workspaceId, workspaceId),
        words
          ? ilike(pdfFile.name, `%${words.replace(/[\\%_]/g, "\\$&")}%`)
          : undefined,
      ),
    )
    .orderBy(desc(pdfFile.updatedAt))
    .limit(500);
}

/** Every read of a PDF goes through here: the id must belong to the actor's workspace. */
export async function getPdf(db: DbOrTx, actor: Actor, id: string) {
  if (!isUuid(id)) notFound();
  const [row] = await db
    .select()
    .from(pdfFile)
    .where(and(eq(pdfFile.id, id), eq(pdfFile.workspaceId, actor.workspaceId)));
  return row ?? notFound();
}

export async function readPdfBytes(row: Pick<PdfRow, "blobKey">) {
  const stream = await blobStore().get(row.blobKey);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function putBytes(workspaceId: string, bytes: Uint8Array) {
  const blobKey = `${workspaceId}/${randomUUID()}`;
  await blobStore().put(
    blobKey,
    new Response(bytes as Uint8Array<ArrayBuffer>).body!,
    bytes.length,
  );
  return blobKey;
}

/** Stores a new PDF in the actor's workspace. */
export async function addPdf(
  db: DbOrTx,
  actor: Actor,
  input: { name: string; bytes: Uint8Array; id?: string },
) {
  const name = pdfName(input.name);
  if (input.id !== undefined && !isUuid(input.id))
    badRequest("This PDF id is not valid.");
  await checkRoom(db, actor.workspaceId, input.bytes.length);
  const pageCount = await countPages(input.bytes);
  const blobKey = await putBytes(actor.workspaceId, input.bytes);
  try {
    const [created] = await db
      .insert(pdfFile)
      .values({
        id: input.id,
        workspaceId: actor.workspaceId,
        name,
        size: input.bytes.length,
        pageCount,
        blobKey,
        createdBy: actor.userId,
        updatedBy: actor.userId,
        // Milliseconds only, so a client can send the value back as `base`.
        updatedAt: new Date(),
      })
      .onConflictDoNothing({ target: pdfFile.id })
      .returning();
    if (!created)
      throw new TRPCError({
        code: "CONFLICT",
        message: "A PDF with this id exists.",
      });
    return created;
  } catch (error) {
    await blobStore().remove(blobKey);
    throw error;
  }
}

/**
 * Saves new bytes over a PDF. The old bytes are deleted after the row points at the new ones.
 * With `base` (the `updatedAt` the client last saw), a newer change on the server wins: the save
 * is refused with CONFLICT, and the client keeps its copy as a new PDF.
 */
export async function replacePdf(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; bytes: Uint8Array; base?: string },
) {
  const current = await getPdf(db, actor, input.id);
  const base = input.base === undefined ? undefined : new Date(input.base);
  if (base && Number.isNaN(base.getTime()))
    badRequest("The base time is not valid.");
  if (base && base.getTime() !== current.updatedAt.getTime()) conflict();
  await checkRoom(db, actor.workspaceId, input.bytes.length, current.size);
  const pageCount = await countPages(input.bytes);
  const blobKey = await putBytes(actor.workspaceId, input.bytes);
  const [updated] = await db
    .update(pdfFile)
    .set({
      blobKey,
      size: input.bytes.length,
      pageCount,
      updatedAt: new Date(),
      updatedBy: actor.userId,
    })
    .where(
      and(
        eq(pdfFile.id, current.id),
        base ? eq(pdfFile.updatedAt, base) : undefined,
      ),
    )
    .returning();
  if (!updated) {
    await blobStore().remove(blobKey);
    conflict();
  }
  await blobStore()
    .remove(current.blobKey)
    .catch((error: unknown) => console.error("Could not delete", error));
  return updated;
}

export async function renamePdf(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; name: string },
) {
  const current = await getPdf(db, actor, input.id);
  const [updated] = await db
    .update(pdfFile)
    .set({
      name: pdfName(input.name),
      updatedAt: new Date(),
      updatedBy: actor.userId,
    })
    .where(eq(pdfFile.id, current.id))
    .returning({
      id: pdfFile.id,
      name: pdfFile.name,
      updatedAt: pdfFile.updatedAt,
    });
  return updated!;
}

/** Deletes the row first, then the bytes: a failed blob delete leaves only an orphan object. */
export async function deletePdf(db: DbOrTx, actor: Actor, id: string) {
  const current = await getPdf(db, actor, id);
  await db.delete(pdfFile).where(eq(pdfFile.id, current.id));
  await blobStore()
    .remove(current.blobKey)
    .catch((error: unknown) => console.error("Could not delete", error));
  return { id: current.id, name: current.name };
}
