import type { z } from "zod/v4";
import type { createPagesInput } from "~/features/import/import-input";
import type { KnownPage } from "~/features/import/plan-pages";
import type { DocNode } from "~/features/pages/doc";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { docText, emptyDoc } from "~/features/pages/doc";
import { page } from "~/features/pages/server/schema";
import { syncLinks } from "~/features/pages/server/service";

const edited = sql<boolean>`${page.updatedAt} > ${page.importedAt}`;

// Two people can have a vault with the same name and files, so an id made of names counts only for
// the person who imports. Notion's own ids are the same page for everyone.
const storedId = (userId: string, importId: string) =>
  importId.startsWith("notion:") ? importId : `${userId}/${importId}`;

export async function knownPages(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  importIds: string[],
): Promise<KnownPage[]> {
  const asked = new Map(importIds.map((id) => [storedId(userId, id), id]));
  const rows = await db
    .select({ importId: sql<string>`${page.importId}`, id: page.id, edited })
    .from(page)
    .where(
      and(
        eq(page.workspaceId, workspaceId),
        inArray(page.importId, [...asked.keys()]),
      ),
    );
  return rows.map((row) => ({ ...row, importId: asked.get(row.importId)! }));
}

/** Adds the new pages empty. Every page exists before the texts come, so links between them hold. */
export async function createImportedPages(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  { pages }: z.infer<typeof createPagesInput>,
) {
  const now = new Date();
  await db
    .insert(page)
    .values(
      pages.map(({ id, importId, title, modifiedAt }) => {
        const date = modifiedAt && modifiedAt < now ? modifiedAt : now;
        return {
          id,
          workspaceId,
          title,
          doc: emptyDoc,
          importId: storedId(userId, importId),
          importedAt: now,
          createdBy: userId,
          updatedBy: userId,
          createdAt: date,
          updatedAt: date,
        };
      }),
    )
    .onConflictDoNothing();
}

/** Writes the texts. Returns the ids of pages it left alone, because someone changed or deleted them. */
export async function fillImportedPages(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  pages: { id: string; title: string; doc: DocNode }[],
) {
  const left: string[] = [];
  for (const { id, title, doc } of pages) {
    await db.transaction(async (tx) => {
      const now = new Date();
      const json = JSON.stringify(doc);
      const isEmpty = sql`${page.doc} = ${JSON.stringify(emptyDoc)}::jsonb`;
      const [saved] = await tx
        .update(page)
        .set({
          title,
          doc,
          text: docText(doc),
          updatedBy: userId,
          // An unchanged page and the first text keep their place in the list. The first text moves the time
          // by 1 ms, because the desktop and phone apps read a page again only when its time changed.
          updatedAt: sql`case when ${page.title} = ${title} and ${page.doc} = ${json}::jsonb then ${page.updatedAt} when ${page.title} = ${title} and ${isEmpty} then ${page.updatedAt} + interval '1 millisecond' else ${now.toISOString()}::timestamptz end`,
          importedAt: sql`greatest(${now.toISOString()}::timestamptz, ${page.updatedAt} + interval '1 millisecond')`,
        })
        .where(
          and(
            eq(page.id, id),
            eq(page.workspaceId, workspaceId),
            sql`${page.updatedAt} <= ${page.importedAt}`,
          ),
        )
        .returning({ id: page.id });
      if (saved) await syncLinks(tx, workspaceId, id, doc);
      else left.push(id);
    });
  }
  return left;
}
