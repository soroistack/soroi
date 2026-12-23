import { randomUUID } from "node:crypto";
import type { MailImport } from "~/features/imports/server/schema";
import type { Mailbox } from "~/features/mailbox/server/schema";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { PART_BYTES } from "~/features/imports/part-size";
import { partKey, queueImport } from "~/features/imports/server/run-import";
import { mailImport } from "~/features/imports/server/schema";
import { publish } from "~/features/live/server/live-bus";
import { quotaBytes, usedBytes } from "~/features/mailbox/server/service";
import { blobStore, putSealed } from "~/features/storage/server/blob-store";
import { open, seal } from "~/platform/sealed";

const ABANDONED_DAYS = 7;

export function importView(row: MailImport) {
  const { id, size, parts, state, readBytes, added, duplicates, skipped } = row;
  return {
    id,
    name: open("mail.import.name", id, row.name),
    size,
    parts,
    state,
    readBytes,
    added,
    duplicates,
    skipped,
    createdAt: row.createdAt,
  };
}

async function requireImport(db: DbOrTx, box: Mailbox, id: string) {
  const [row] = await db
    .select()
    .from(mailImport)
    .where(and(eq(mailImport.mailboxId, box.id), eq(mailImport.id, id)));
  if (!row)
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This import does not exist.",
    });
  return row;
}

export async function listImports(db: DbOrTx, box: Mailbox) {
  const rows = await db
    .select()
    .from(mailImport)
    .where(eq(mailImport.mailboxId, box.id))
    .orderBy(desc(mailImport.createdAt))
    .limit(20);
  return rows.map(importView);
}

/** Starts an upload. The same file again goes on where its upload stopped. */
export async function startImport(
  db: Db,
  box: Mailbox,
  file: { name: string; size: number },
) {
  const same = (await listImports(db, box)).find(
    (item) =>
      item.state === "uploading" &&
      item.name === file.name &&
      item.size === file.size,
  );
  if (same) return same;
  if ((await usedBytes(db, box)) + file.size > quotaBytes())
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "This file does not fit into your mailbox.",
    });
  const id = randomUUID();
  const [row] = await db
    .insert(mailImport)
    .values({
      id,
      mailboxId: box.id,
      name: seal("mail.import.name", id, file.name),
      size: file.size,
      state: "uploading",
    })
    .returning();
  publish(box.id, {});
  return importView(row!);
}

/** Stores the next part. The last one starts the import. */
export async function addPart(
  db: Db,
  box: Mailbox,
  id: string,
  part: number,
  bytes: Buffer,
) {
  const row = await requireImport(db, box, id);
  // The answer to an earlier try got lost. The part is here.
  if (part < row.parts) return { parts: row.parts };
  const expected = Math.min(PART_BYTES, row.size - part * PART_BYTES);
  if (
    row.state !== "uploading" ||
    part !== row.parts ||
    bytes.length !== expected
  )
    throw new TRPCError({
      code: "CONFLICT",
      message: "The upload got out of step. Pick the file again.",
    });
  await putSealed(partKey(row, part), bytes);
  const last = (part + 1) * PART_BYTES >= row.size;
  const [updated] = await db
    .update(mailImport)
    .set({ parts: part + 1, state: last ? "running" : "uploading" })
    .where(and(eq(mailImport.id, id), eq(mailImport.parts, part)))
    .returning({ id: mailImport.id });
  if (updated && last) {
    publish(box.id, {});
    queueImport(db, id);
  }
  return { parts: part + 1 };
}

export async function cancelUpload(db: Db, box: Mailbox, id: string) {
  const row = await requireImport(db, box, id);
  if (row.state !== "uploading")
    throw new TRPCError({
      code: "CONFLICT",
      message: "This file is already uploaded.",
    });
  await dropUpload(db, row);
  publish(box.id, {});
}

async function dropUpload(db: Db, row: MailImport) {
  await db.delete(mailImport).where(eq(mailImport.id, row.id));
  // One more than counted: a part can be stored without its count.
  for (let part = 0; part <= row.parts; part += 1)
    await blobStore().remove(partKey(row, part));
}

/** After a start: goes on with running imports and drops uploads nobody finished. */
export async function resumeImports(db: Db) {
  const old = await db
    .select()
    .from(mailImport)
    .where(
      and(
        eq(mailImport.state, "uploading"),
        lt(
          mailImport.createdAt,
          sql`now() - make_interval(days => ${ABANDONED_DAYS})`,
        ),
      ),
    );
  for (const row of old) await dropUpload(db, row);
  const running = await db
    .select({ id: mailImport.id })
    .from(mailImport)
    .where(eq(mailImport.state, "running"));
  for (const row of running) queueImport(db, row.id);
}
