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

export function knownPages(
  db: DbOrTx,
  workspaceId: string,
  importIds: string[],
): Promise<KnownPage[]> {
  return db
    .select({ importId: sql<string>`${page.importId}`, id: page.id, edited })
    .from(page)
    .where(
      and(eq(page.workspaceId, workspaceId), inArray(page.importId, importIds)),
    );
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
          importId,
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
      const [saved] = await tx
        .update(page)
        .set({
          title,
          doc,
          text: docText(doc),
          updatedBy: userId,
          // The first text and an unchanged page keep their place in the list.
          updatedAt: sql`case when ${page.title} = ${title} and (${page.doc} = ${json}::jsonb or ${page.doc} = ${JSON.stringify(emptyDoc)}::jsonb) then ${page.updatedAt} else ${now.toISOString()}::timestamptz end`,
          importedAt: now,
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
