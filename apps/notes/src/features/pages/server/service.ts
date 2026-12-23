import { randomUUID } from "node:crypto";
import type { Stored } from "@soroi/encryption";
import type { DocNode } from "~/features/pages/doc";
import type { PagePlan } from "~/features/pages/plan";
import type { DbOrTx } from "~/platform/db";
import { SealError } from "@soroi/encryption";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { docLinks, emptyDoc } from "~/features/pages/doc";
import { tidyPlan } from "~/features/pages/plan";
import { page, pageLink } from "~/features/pages/server/schema";
import {
  openDoc,
  openPageText,
  openSummary,
  openTitle,
  sealDoc,
  sealTitle,
} from "~/features/pages/server/sealed-page";
import { keys } from "~/platform/encryption";

// Encrypted excerpts have their own column. SQL cuts the others from the plain text.
export const storedExcerpt = sql<
  Stored<string>
>`coalesce(${page.excerpt}, left(${page.text}, 160))`;

// One row of the page list. The excerpt and the share flag show in the sidebar and on the index.
const summary = {
  id: page.id,
  title: page.title,
  excerpt: storedExcerpt,
  shared: sql<boolean>`${page.shareId} is not null`,
  // The task list reads the due date and the done state from it.
  plan: page.plan,
  createdAt: page.createdAt,
  updatedAt: page.updatedAt,
};

// The row as stored. `getPage` opens the title and the doc.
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
async function syncLinks(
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

export async function listPages(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select(summary)
    .from(page)
    .where(eq(page.workspaceId, workspaceId))
    .orderBy(desc(page.updatedAt));
  return rows.map((row) => openSummary(keys, row));
}

export async function backlinksOf(db: DbOrTx, pageId: string) {
  const rows = await db
    .select(summary)
    .from(pageLink)
    .innerJoin(page, eq(page.id, pageLink.fromId))
    .where(eq(pageLink.toId, pageId))
    .orderBy(desc(page.updatedAt));
  return rows.map((row) => openSummary(keys, row));
}

export async function getPage(db: DbOrTx, workspaceId: string, pageId: string) {
  const found = await findPage(db, workspaceId, pageId);
  return {
    page: {
      ...found,
      title: openTitle(keys, found),
      doc: openDoc(keys, found),
    },
    backlinks: await backlinksOf(db, found.id),
  };
}

export async function createPage(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  title: string,
  plan: PagePlan | null = null,
  id: string = randomUUID(),
) {
  const [created] = await db
    .insert(page)
    .values({
      id,
      workspaceId,
      title: sealTitle(keys, id, title),
      plan: plan ? tidyPlan(plan) : null,
      ...sealDoc(keys, id, emptyDoc),
      createdBy: userId,
      updatedBy: userId,
    })
    .returning(summary);
  return openSummary(keys, created!);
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
        ...(input.title === undefined
          ? {}
          : { title: sealTitle(keys, pageId, input.title) }),
        ...(input.doc ? sealDoc(keys, pageId, input.doc) : {}),
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(eq(page.id, pageId))
      .returning(summary);
    return openSummary(keys, saved!);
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

const SEARCH_STEP = 200;

// The database cannot search encrypted text. The pages open here in small steps, newest first, until there
// are enough matches.
export async function searchPages(
  db: DbOrTx,
  workspaceId: string,
  query: string,
  limit = 20,
) {
  const needle = query.toLowerCase();
  const ids = await db
    .select({ id: page.id })
    .from(page)
    .where(eq(page.workspaceId, workspaceId))
    .orderBy(desc(page.updatedAt));
  const matches: (Awaited<ReturnType<typeof listPages>>[number] & {
    snippet: string | null;
  })[] = [];
  for (let at = 0; at < ids.length; at += SEARCH_STEP) {
    const rows = await db
      .select({ ...summary, text: page.text })
      .from(page)
      .where(
        inArray(
          page.id,
          ids.slice(at, at + SEARCH_STEP).map((row) => row.id),
        ),
      )
      .orderBy(desc(page.updatedAt));
    for (const { text: storedText, ...row } of rows) {
      const text = searchText(row.id, storedText);
      const found = text.toLowerCase().indexOf(needle);
      const opened = openSummary(keys, row);
      if (found === -1 && !opened.title.toLowerCase().includes(needle))
        continue;
      const snippet =
        found === -1
          ? null
          : text
              .slice(Math.max(0, found - 30), found + 60)
              .replace(/\s+/g, " ");
      matches.push({ ...opened, snippet });
      if (matches.length === limit) return matches;
    }
  }
  return matches;
}

// A damaged page has no text to find, and the others still show.
function searchText(id: string, text: Stored<string>) {
  try {
    return openPageText(keys, { id, text });
  } catch (error) {
    if (error instanceof SealError) return "";
    throw error;
  }
}
