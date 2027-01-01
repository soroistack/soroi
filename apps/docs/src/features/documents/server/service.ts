import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { docText, emptyDoc } from "~/features/documents/doc";
import { document } from "~/features/documents/server/schema";

// One row of the document list.
const summary = {
  id: document.id,
  title: document.title,
  excerpt: sql<string>`left(${document.text}, 160)`,
  shared: sql<boolean>`${document.shareId} is not null`,
  pageSize: document.pageSize,
  updatedAt: document.updatedAt,
};

export type DocumentSummary = Awaited<ReturnType<typeof listDocuments>>[number];

export async function findDocument(
  db: DbOrTx,
  workspaceId: string,
  documentId: string,
) {
  const [found] = await db
    .select()
    .from(document)
    .where(
      and(eq(document.id, documentId), eq(document.workspaceId, workspaceId)),
    );
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Document not found." });
  }
  return found;
}

export function listDocuments(db: DbOrTx, workspaceId: string) {
  return db
    .select(summary)
    .from(document)
    .where(eq(document.workspaceId, workspaceId))
    .orderBy(desc(document.updatedAt));
}

export async function createDocument(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: { id?: string; title: string; body?: DocNode; pageSize?: PageSize },
) {
  const body = input.body ?? emptyDoc;
  const [created] = await db
    .insert(document)
    .values({
      id: input.id,
      workspaceId,
      title: input.title,
      body,
      text: docText(body),
      pageSize: input.pageSize ?? "a4",
      createdBy: userId,
      updatedBy: userId,
    })
    .onConflictDoNothing({ target: document.id })
    .returning(summary);
  if (created) return created;
  const { id } = await findDocument(db, workspaceId, input.id!);
  const [found] = await db
    .select(summary)
    .from(document)
    .where(eq(document.id, id));
  return found!;
}

export async function saveDocument(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  documentId: string,
  input: { title?: string; body?: DocNode; pageSize?: PageSize },
) {
  await findDocument(db, workspaceId, documentId);
  const [saved] = await db
    .update(document)
    .set({
      ...(input.title === undefined ? {} : { title: input.title }),
      ...(input.body ? { body: input.body, text: docText(input.body) } : {}),
      ...(input.pageSize ? { pageSize: input.pageSize } : {}),
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(eq(document.id, documentId))
    .returning(summary);
  return saved!;
}

export async function removeDocument(
  db: DbOrTx,
  workspaceId: string,
  documentId: string,
) {
  await findDocument(db, workspaceId, documentId);
  await db.delete(document).where(eq(document.id, documentId));
}

export async function searchDocuments(
  db: DbOrTx,
  workspaceId: string,
  query: string,
  limit = 20,
) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db
    .select({ ...summary, text: document.text })
    .from(document)
    .where(
      and(
        eq(document.workspaceId, workspaceId),
        or(ilike(document.title, pattern), ilike(document.text, pattern)),
      ),
    )
    .orderBy(desc(document.updatedAt))
    .limit(limit);
  const needle = query.toLowerCase();
  return rows.map(({ text, ...row }) => {
    const at = text.toLowerCase().indexOf(needle);
    const snippet =
      at === -1
        ? null
        : text.slice(Math.max(0, at - 30), at + 60).replace(/\s+/g, " ");
    return { ...row, snippet };
  });
}

/**
 * Saves a whole document from the desktop app, with the id the app made. `base` is the `updatedAt`
 * the app last saw, or null for a document the server must not have yet. When the server copy
 * changed since then, nothing is saved and the app keeps both copies.
 */
export async function putDocument(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: {
    id: string;
    title: string;
    body: DocNode;
    pageSize: PageSize;
    base: string | null;
  },
) {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select({
        workspaceId: document.workspaceId,
        updatedAt: document.updatedAt,
      })
      .from(document)
      .where(eq(document.id, input.id))
      .for("update");
    if (found && found.workspaceId !== workspaceId) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Document not found.",
      });
    }
    const seen = found?.updatedAt.toISOString() ?? null;
    if (seen !== (input.base ? new Date(input.base).toISOString() : null)) {
      return { ok: false as const, updatedAt: seen };
    }
    const now = new Date();
    const values = {
      title: input.title,
      body: input.body,
      text: docText(input.body),
      pageSize: input.pageSize,
      updatedBy: userId,
      updatedAt: now,
    };
    if (found) {
      await tx.update(document).set(values).where(eq(document.id, input.id));
    } else {
      await tx
        .insert(document)
        .values({ ...values, id: input.id, workspaceId, createdBy: userId });
    }
    return { ok: true as const, updatedAt: now.toISOString() };
  });
}
