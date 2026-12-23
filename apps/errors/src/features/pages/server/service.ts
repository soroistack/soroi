import type { PageInput, PageMonitorsInput } from "~/features/pages/page-input";
import type { Actor } from "~/platform/actor";
import type { StatusDbOrTx } from "~/platform/postgres";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { monitor } from "~/features/monitors/server/schema";
import { pageInput, pageMonitorsInput } from "~/features/pages/page-input";
import { page, pageMonitor } from "~/features/pages/server/schema";

export async function requirePage(db: StatusDbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(page)
    .where(and(eq(page.id, id), eq(page.workspaceId, actor.workspaceId)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such page." });
  return row;
}

async function assertFreeSlug(
  db: StatusDbOrTx,
  slug: string,
  exceptId?: string,
) {
  const [taken] = await db
    .select({ id: page.id })
    .from(page)
    .where(
      and(eq(page.slug, slug), exceptId ? ne(page.id, exceptId) : undefined),
    );
  if (taken) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "Another status page has this address. Pick another one.",
    });
  }
}

export async function listPages(db: StatusDbOrTx, actor: Actor) {
  return db
    .select({
      id: page.id,
      title: page.title,
      slug: page.slug,
      published: page.published,
      monitors:
        sql<number>`(select count(*) from ${pageMonitor} where ${pageMonitor.pageId} = ${page.id})`.mapWith(
          Number,
        ),
    })
    .from(page)
    .where(eq(page.workspaceId, actor.workspaceId))
    .orderBy(asc(sql`lower(${page.title})`));
}

export async function getPage(db: StatusDbOrTx, actor: Actor, id: string) {
  const row = await requirePage(db, actor, id);
  const items = await db
    .select({
      monitorId: pageMonitor.monitorId,
      label: pageMonitor.label,
      name: monitor.name,
    })
    .from(pageMonitor)
    .innerJoin(monitor, eq(monitor.id, pageMonitor.monitorId))
    .where(eq(pageMonitor.pageId, row.id))
    .orderBy(asc(pageMonitor.position));
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    published: row.published,
    items,
  };
}

export async function createPage(
  db: StatusDbOrTx,
  actor: Actor,
  input: PageInput,
) {
  const values = pageInput.parse(input);
  await assertFreeSlug(db, values.slug);
  const [row] = await db
    .insert(page)
    .values({ ...values, workspaceId: actor.workspaceId })
    .returning();
  return row!;
}

export async function updatePage(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  input: PageInput,
) {
  const before = await requirePage(db, actor, id);
  const values = pageInput.parse(input);
  await assertFreeSlug(db, values.slug, before.id);
  const [row] = await db
    .update(page)
    .set({ ...values, updatedAt: new Date() })
    .where(eq(page.id, before.id))
    .returning();
  return row!;
}

// Replaces the page's monitors. The list order is the order on the page.
export async function setPageMonitors(
  db: StatusDbOrTx,
  actor: Actor,
  id: string,
  input: PageMonitorsInput,
) {
  const row = await requirePage(db, actor, id);
  const items = pageMonitorsInput.parse(input);
  const ids = items.map((item) => item.monitorId);
  if (new Set(ids).size !== ids.length) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "A monitor is on the list twice.",
    });
  }
  if (ids.length > 0) {
    const own = await db
      .select({ id: monitor.id })
      .from(monitor)
      .where(
        and(
          inArray(monitor.id, ids),
          eq(monitor.workspaceId, actor.workspaceId),
        ),
      );
    if (own.length !== ids.length) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "A monitor is not in this workspace.",
      });
    }
  }
  await db.transaction(async (tx) => {
    await tx.delete(pageMonitor).where(eq(pageMonitor.pageId, row.id));
    if (items.length > 0) {
      await tx.insert(pageMonitor).values(
        items.map((item, position) => ({
          pageId: row.id,
          monitorId: item.monitorId,
          label: item.label,
          position,
        })),
      );
    }
    await tx
      .update(page)
      .set({ updatedAt: new Date() })
      .where(eq(page.id, row.id));
  });
}

export async function deletePage(db: StatusDbOrTx, actor: Actor, id: string) {
  const row = await requirePage(db, actor, id);
  await db.delete(page).where(eq(page.id, row.id));
}
