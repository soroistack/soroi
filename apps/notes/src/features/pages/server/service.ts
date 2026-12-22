import type { DocNode } from "~/features/pages/doc";
import type { PagePlan } from "~/features/pages/plan";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { docLinks, docText, emptyDoc } from "~/features/pages/doc";
import { tidyPlan } from "~/features/pages/plan";
import { page, pageLink } from "~/features/pages/server/schema";

// One row of the page list. The excerpt and the share flag show in the sidebar and on the index.
const summary = {
  id: page.id,
  title: page.title,
  excerpt: sql<string>`left(${page.text}, 160)`,
  shared: sql<boolean>`${page.shareId} is not null`,
  // The task list reads the due date and the done state from it.
  plan: page.plan,
  createdAt: page.createdAt,
  updatedAt: page.updatedAt,
};

export async function findPage(
  db: DbOrTx,
  workspaceId: string,
  pageId: string,
) {
  const [found] = await db
    .select()
    .from(page)
    .where(and(eq(page.id, pageId), eq(page.workspaceId, workspaceId)));
  if (!found) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Page not found." });
  }
  return found;
}

// Keeps page_link equal to the links in the doc. Links to pages of other workspaces are dropped.
export async function syncLinks(
  tx: DbOrTx,
  workspaceId: string,
  fromId: string,
  doc: DocNode,
) {
  await tx.delete(pageLink).where(eq(pageLink.fromId, fromId));
  const ids = docLinks(doc).filter((id) => id !== fromId);
  if (ids.length === 0) return;
  const targets = await tx
    .select({ id: page.id })
    .from(page)
    .where(and(eq(page.workspaceId, workspaceId), inArray(page.id, ids)));
  if (targets.length === 0) return;
  await tx
    .insert(pageLink)
    .values(targets.map((target) => ({ fromId, toId: target.id })));
}

export function listPages(db: DbOrTx, workspaceId: string) {
  return db
    .select(summary)
    .from(page)
    .where(eq(page.workspaceId, workspaceId))
    .orderBy(desc(page.updatedAt));
}

export function backlinksOf(db: DbOrTx, pageId: string) {
  return db
    .select(summary)
    .from(pageLink)
    .innerJoin(page, eq(page.id, pageLink.fromId))
    .where(eq(pageLink.toId, pageId))
    .orderBy(desc(page.updatedAt));
}

export async function getPage(db: DbOrTx, workspaceId: string, pageId: string) {
  const found = await findPage(db, workspaceId, pageId);
  return { page: found, backlinks: await backlinksOf(db, found.id) };
}

export async function createPage(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  title: string,
  plan: PagePlan | null = null,
  id?: string,
) {
  const [created] = await db
    .insert(page)
    .values({
      id,
      workspaceId,
      title,
      plan: plan ? tidyPlan(plan) : null,
      doc: emptyDoc,
      createdBy: userId,
      updatedBy: userId,
    })
    .returning(summary);
  return created!;
}

export function savePage(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  pageId: string,
  input: { title?: string; doc?: DocNode },
) {
  return db.transaction(async (tx) => {
    await findPage(tx, workspaceId, pageId);
    if (input.doc) await syncLinks(tx, workspaceId, pageId, input.doc);
    const [saved] = await tx
      .update(page)
      .set({
        ...(input.title === undefined ? {} : { title: input.title }),
        ...(input.doc ? { doc: input.doc, text: docText(input.doc) } : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(eq(page.id, pageId))
      .returning(summary);
    return saved!;
  });
}

export async function setPlan(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  pageId: string,
  plan: PagePlan | null,
) {
  await findPage(db, workspaceId, pageId);
  const tidy = plan ? tidyPlan(plan) : null;
  await db
    .update(page)
    .set({ plan: tidy, updatedBy: userId, updatedAt: new Date() })
    .where(eq(page.id, pageId));
  return tidy;
}

export async function searchPages(
  db: DbOrTx,
  workspaceId: string,
  query: string,
  limit = 20,
) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await db
    .select({ ...summary, text: page.text })
    .from(page)
    .where(
      and(
        eq(page.workspaceId, workspaceId),
        or(ilike(page.title, pattern), ilike(page.text, pattern)),
      ),
    )
    .orderBy(desc(page.updatedAt))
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
