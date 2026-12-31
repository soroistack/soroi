import { randomBytes } from "node:crypto";
import type { Edit } from "~/features/formulas/refs";
import type { CellFormat } from "~/features/workbooks/format";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, inArray, like, lt, sql } from "drizzle-orm";
import { adjustForEdit, renameTabRefs } from "~/features/formulas/refs";
import { formatOf, isPlain } from "~/features/workbooks/format";
import { cell, tab, workbook } from "~/features/workbooks/server/schema";

export type Actor = { userId: string; workspaceId: string };

export type CellInput = {
  row: number;
  col: number;
  input: string;
} & Partial<CellFormat>;

export type TabData = {
  id: string;
  name: string;
  position: number;
  colWidths: Record<string, number>;
  cells: ({ row: number; col: number; input: string } & CellFormat)[];
};

export type WorkbookData = {
  id: string;
  title: string;
  shareId: string | null;
  updatedAt: Date;
  tabs: TabData[];
};

export const DEFAULT_TITLE = "Untitled sheet";
const MAX_TABS = 50;

const notFound = (what: string) =>
  new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });

export async function requireWorkbook(
  db: DbOrTx,
  actor: Actor,
  workbookId: string,
) {
  const [row] = await db
    .select()
    .from(workbook)
    .where(
      and(
        eq(workbook.id, workbookId),
        eq(workbook.workspaceId, actor.workspaceId),
      ),
    );
  if (!row) throw notFound("Sheet");
  return row;
}

export async function requireTab(db: DbOrTx, actor: Actor, tabId: string) {
  const [row] = await db
    .select({ tab, workbookId: workbook.id })
    .from(tab)
    .innerJoin(workbook, eq(workbook.id, tab.workbookId))
    .where(and(eq(tab.id, tabId), eq(workbook.workspaceId, actor.workspaceId)));
  if (!row) throw notFound("Tab");
  return row.tab;
}

async function touch(db: DbOrTx, actor: Actor, workbookId: string) {
  await db
    .update(workbook)
    .set({ updatedAt: new Date(), updatedBy: actor.userId })
    .where(eq(workbook.id, workbookId));
}

export function listWorkbooks(db: DbOrTx, actor: Actor) {
  return db
    .select({
      id: workbook.id,
      title: workbook.title,
      shared: sql<boolean>`${workbook.shareId} is not null`,
      updatedAt: workbook.updatedAt,
    })
    .from(workbook)
    .where(eq(workbook.workspaceId, actor.workspaceId))
    .orderBy(desc(workbook.updatedAt));
}

export async function getWorkbook(
  db: DbOrTx,
  actor: Actor,
  workbookId: string,
): Promise<WorkbookData> {
  return workbookData(db, await requireWorkbook(db, actor, workbookId));
}

async function workbookData(
  db: DbOrTx,
  book: typeof workbook.$inferSelect,
): Promise<WorkbookData> {
  const workbookId = book.id;
  const tabs = await db
    .select()
    .from(tab)
    .where(eq(tab.workbookId, workbookId))
    .orderBy(asc(tab.position), asc(tab.createdAt));
  const cells = tabs.length
    ? await db
        .select({
          tabId: cell.tabId,
          row: cell.row,
          col: cell.col,
          input: cell.input,
          bold: cell.bold,
          italic: cell.italic,
          align: cell.align,
          numberFormat: cell.numberFormat,
          fill: cell.fill,
        })
        .from(cell)
        .where(
          inArray(
            cell.tabId,
            tabs.map((row) => row.id),
          ),
        )
        .orderBy(asc(cell.row), asc(cell.col))
    : [];
  return {
    id: book.id,
    title: book.title,
    shareId: book.shareId,
    updatedAt: book.updatedAt,
    tabs: tabs.map((row) => ({
      id: row.id,
      name: row.name,
      position: row.position,
      colWidths: row.colWidths,
      cells: cells
        .filter((item) => item.tabId === row.id)
        .map(({ tabId: _tabId, ...rest }) => rest),
    })),
  };
}

async function writeCells(
  db: DbOrTx,
  actor: Actor,
  tabId: string,
  cells: CellInput[],
) {
  // The last change of a cell wins when a batch names it twice.
  const latest = new Map<string, CellInput>();
  for (const item of cells) latest.set(`${item.row}:${item.col}`, item);
  const keep = [...latest.values()].filter(
    (item) => item.input !== "" || !isPlain(item),
  );
  const drop = [...latest.values()].filter(
    (item) => item.input === "" && isPlain(item),
  );
  const now = new Date();
  for (let at = 0; at < keep.length; at += 1000) {
    await db
      .insert(cell)
      .values(
        keep.slice(at, at + 1000).map((item) => ({
          tabId,
          row: item.row,
          col: item.col,
          input: item.input,
          ...formatOf(item),
          updatedBy: actor.userId,
          updatedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [cell.tabId, cell.row, cell.col],
        set: {
          input: sql`excluded.input`,
          bold: sql`excluded.bold`,
          italic: sql`excluded.italic`,
          align: sql`excluded.align`,
          numberFormat: sql`excluded.number_format`,
          fill: sql`excluded.fill`,
          updatedBy: sql`excluded.updated_by`,
          updatedAt: sql`excluded.updated_at`,
        },
      });
  }
  for (const item of drop) {
    await db
      .delete(cell)
      .where(
        and(
          eq(cell.tabId, tabId),
          eq(cell.row, item.row),
          eq(cell.col, item.col),
        ),
      );
  }
}

function uniqueName(wanted: string, taken: string[]) {
  const lower = new Set(taken.map((name) => name.toLowerCase()));
  if (!lower.has(wanted.toLowerCase())) return wanted;
  for (let n = 2; ; n++) {
    const name = `${wanted} ${n}`;
    if (!lower.has(name.toLowerCase())) return name;
  }
}

export async function createWorkbook(
  db: DbOrTx,
  actor: Actor,
  input: {
    id?: string;
    title?: string;
    tabs?: { name: string; cells: CellInput[] }[];
  },
) {
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(workbook)
      .values({
        id: input.id,
        workspaceId: actor.workspaceId,
        title: input.title?.trim() || DEFAULT_TITLE,
        createdBy: actor.userId,
        updatedBy: actor.userId,
      })
      .onConflictDoNothing({ target: workbook.id })
      .returning({ id: workbook.id });
    if (!created) {
      const { id } = await requireWorkbook(tx, actor, input.id!);
      return { id };
    }
    const tabs = input.tabs?.length
      ? input.tabs
      : [{ name: "Sheet1", cells: [] }];
    const names: string[] = [];
    for (const [position, item] of tabs.entries()) {
      const name = uniqueName(
        item.name.trim() || `Sheet${position + 1}`,
        names,
      );
      names.push(name);
      const [made] = await tx
        .insert(tab)
        .values({ workbookId: created.id, name, position })
        .returning({ id: tab.id });
      await writeCells(tx, actor, made!.id, item.cells);
    }
    return { id: created.id };
  });
}

export type PutTab = {
  id: string;
  name: string;
  colWidths: Record<string, number>;
  cells: CellInput[];
};

/**
 * Saves a whole sheet from the desktop app, with the ids the app made. `base` is the `updatedAt` the
 * app last saw, or null for a sheet the server must not have yet. When the server copy changed since
 * then, nothing is saved and the app keeps both copies.
 */
export async function putWorkbook(
  db: DbOrTx,
  actor: Actor,
  input: { id: string; title: string; base: string | null; tabs: PutTab[] },
) {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(workbook)
      .where(eq(workbook.id, input.id))
      .for("update");
    if (found && found.workspaceId !== actor.workspaceId)
      throw notFound("Sheet");
    const seen = found?.updatedAt.toISOString() ?? null;
    if (seen !== (input.base ? new Date(input.base).toISOString() : null))
      return { ok: false as const, updatedAt: seen };
    const now = new Date();
    const title = input.title.trim() || DEFAULT_TITLE;
    if (found) {
      await tx
        .update(workbook)
        .set({ title, updatedAt: now, updatedBy: actor.userId })
        .where(eq(workbook.id, input.id));
    } else {
      await tx.insert(workbook).values({
        id: input.id,
        workspaceId: actor.workspaceId,
        title,
        createdBy: actor.userId,
        updatedBy: actor.userId,
        updatedAt: now,
      });
    }
    const ids = input.tabs.map((item) => item.id);
    const others = await tx
      .select({ id: tab.id, workbookId: tab.workbookId })
      .from(tab)
      .where(inArray(tab.id, ids));
    if (others.some((row) => row.workbookId !== input.id))
      throw new TRPCError({ code: "CONFLICT", message: "A tab id is taken." });
    const old = await tx
      .select({ id: tab.id })
      .from(tab)
      .where(eq(tab.workbookId, input.id));
    const gone = old.map((row) => row.id).filter((id) => !ids.includes(id));
    if (gone.length) await tx.delete(tab).where(inArray(tab.id, gone));
    const names: string[] = [];
    for (const [position, item] of input.tabs.entries()) {
      const name = uniqueName(
        item.name.trim() || `Sheet${position + 1}`,
        names,
      );
      names.push(name);
      await tx
        .insert(tab)
        .values({
          id: item.id,
          workbookId: input.id,
          name,
          position,
          colWidths: item.colWidths,
        })
        .onConflictDoUpdate({
          target: tab.id,
          set: { name, position, colWidths: item.colWidths },
        });
      await tx.delete(cell).where(eq(cell.tabId, item.id));
      await writeCells(tx, actor, item.id, item.cells);
    }
    return { ok: true as const, updatedAt: now.toISOString() };
  });
}

export async function renameWorkbook(
  db: DbOrTx,
  actor: Actor,
  workbookId: string,
  title: string,
) {
  await requireWorkbook(db, actor, workbookId);
  await db
    .update(workbook)
    .set({
      title: title.trim() || DEFAULT_TITLE,
      updatedAt: new Date(),
      updatedBy: actor.userId,
    })
    .where(eq(workbook.id, workbookId));
}

export async function deleteWorkbook(
  db: DbOrTx,
  actor: Actor,
  workbookId: string,
) {
  await requireWorkbook(db, actor, workbookId);
  await db.delete(workbook).where(eq(workbook.id, workbookId));
}

export async function setCells(
  db: DbOrTx,
  actor: Actor,
  tabId: string,
  cells: CellInput[],
) {
  return db.transaction(async (tx) => {
    const found = await requireTab(tx, actor, tabId);
    await writeCells(tx, actor, tabId, cells);
    await touch(tx, actor, found.workbookId);
  });
}

async function tabNames(db: DbOrTx, workbookId: string) {
  return db
    .select({ id: tab.id, name: tab.name, position: tab.position })
    .from(tab)
    .where(eq(tab.workbookId, workbookId))
    .orderBy(asc(tab.position));
}

export async function addTab(
  db: DbOrTx,
  actor: Actor,
  workbookId: string,
  input: { name?: string; cells?: CellInput[] },
) {
  return db.transaction(async (tx) => {
    await requireWorkbook(tx, actor, workbookId);
    const tabs = await tabNames(tx, workbookId);
    if (tabs.length >= MAX_TABS) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `A sheet holds ${MAX_TABS} tabs at most.`,
      });
    }
    const name = uniqueName(
      input.name?.trim() || `Sheet${tabs.length + 1}`,
      tabs.map((row) => row.name),
    );
    const position = Math.max(-1, ...tabs.map((row) => row.position)) + 1;
    const [made] = await tx
      .insert(tab)
      .values({ workbookId, name, position })
      .returning({ id: tab.id });
    await writeCells(tx, actor, made!.id, input.cells ?? []);
    await touch(tx, actor, workbookId);
    return { id: made!.id, name };
  });
}

/** Formulas in the whole workbook, for rewrites after a rename or a row or column change. */
async function formulaCells(db: DbOrTx, workbookId: string) {
  return db
    .select({
      tabId: cell.tabId,
      row: cell.row,
      col: cell.col,
      input: cell.input,
    })
    .from(cell)
    .innerJoin(tab, eq(tab.id, cell.tabId))
    .where(and(eq(tab.workbookId, workbookId), like(cell.input, "=%")));
}

async function rewriteFormulas(
  db: DbOrTx,
  workbookId: string,
  rewrite: (input: string, tabId: string) => string,
) {
  for (const item of await formulaCells(db, workbookId)) {
    const next = rewrite(item.input, item.tabId);
    if (next === item.input) continue;
    await db
      .update(cell)
      .set({ input: next })
      .where(
        and(
          eq(cell.tabId, item.tabId),
          eq(cell.row, item.row),
          eq(cell.col, item.col),
        ),
      );
  }
}

export async function renameTab(
  db: DbOrTx,
  actor: Actor,
  tabId: string,
  name: string,
) {
  return db.transaction(async (tx) => {
    const found = await requireTab(tx, actor, tabId);
    const wanted = name.trim();
    if (!wanted)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Give the tab a name.",
      });
    const others = (await tabNames(tx, found.workbookId)).filter(
      (row) => row.id !== tabId,
    );
    if (others.some((row) => row.name.toLowerCase() === wanted.toLowerCase())) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `A tab named "${wanted}" exists.`,
      });
    }
    await tx.update(tab).set({ name: wanted }).where(eq(tab.id, tabId));
    // Formulas that name the tab keep pointing at it.
    await rewriteFormulas(tx, found.workbookId, (input) =>
      renameTabRefs(input, found.name, wanted),
    );
    await touch(tx, actor, found.workbookId);
  });
}

export async function deleteTab(db: DbOrTx, actor: Actor, tabId: string) {
  return db.transaction(async (tx) => {
    const found = await requireTab(tx, actor, tabId);
    const tabs = await tabNames(tx, found.workbookId);
    if (tabs.length <= 1) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "A sheet needs at least one tab.",
      });
    }
    await tx.delete(tab).where(eq(tab.id, tabId));
    await touch(tx, actor, found.workbookId);
  });
}

export async function moveTab(
  db: DbOrTx,
  actor: Actor,
  tabId: string,
  position: number,
) {
  return db.transaction(async (tx) => {
    const found = await requireTab(tx, actor, tabId);
    const tabs = (await tabNames(tx, found.workbookId)).filter(
      (row) => row.id !== tabId,
    );
    const at = Math.max(0, Math.min(position, tabs.length));
    const order = [
      ...tabs.slice(0, at).map((row) => row.id),
      tabId,
      ...tabs.slice(at).map((row) => row.id),
    ];
    for (const [index, id] of order.entries()) {
      await tx.update(tab).set({ position: index }).where(eq(tab.id, id));
    }
    await touch(tx, actor, found.workbookId);
  });
}

export async function setColWidth(
  db: DbOrTx,
  actor: Actor,
  tabId: string,
  col: number,
  width: number,
) {
  const found = await requireTab(db, actor, tabId);
  await db
    .update(tab)
    .set({
      colWidths: { ...found.colWidths, [String(col)]: Math.round(width) },
    })
    .where(eq(tab.id, tabId));
}

/** Inserts (count > 0) or deletes (count < 0) rows or columns, and keeps formulas pointing at the same cells. */
export async function editLines(
  db: DbOrTx,
  actor: Actor,
  tabId: string,
  edit: Edit,
) {
  return db.transaction(async (tx) => {
    const found = await requireTab(tx, actor, tabId);
    const line = edit.axis === "row" ? cell.row : cell.col;
    const inTab = eq(cell.tabId, tabId);
    if (edit.count < 0) {
      await tx
        .delete(cell)
        .where(and(inTab, gte(line, edit.at), lt(line, edit.at - edit.count)));
    }
    const from = edit.count < 0 ? edit.at - edit.count : edit.at;
    // Two steps through negative numbers, so no row hits the primary key of a row not moved yet.
    await tx
      .update(cell)
      .set(
        edit.axis === "row"
          ? { row: sql`-(${cell.row} + ${edit.count}) - 1` }
          : { col: sql`-(${cell.col} + ${edit.count}) - 1` },
      )
      .where(and(inTab, gte(line, from)));
    await tx
      .update(cell)
      .set(
        edit.axis === "row"
          ? { row: sql`-${cell.row} - 1` }
          : { col: sql`-${cell.col} - 1` },
      )
      .where(and(inTab, lt(line, 0)));
    if (edit.axis === "col") {
      const widths: Record<string, number> = {};
      for (const [key, width] of Object.entries(found.colWidths)) {
        const col = Number(key);
        if (col < edit.at) widths[key] = width;
        else if (edit.count > 0) widths[String(col + edit.count)] = width;
        else if (col >= edit.at - edit.count)
          widths[String(col + edit.count)] = width;
      }
      await tx.update(tab).set({ colWidths: widths }).where(eq(tab.id, tabId));
    }
    await rewriteFormulas(tx, found.workbookId, (input, owner) =>
      adjustForEdit(input, edit, found.name, owner === tabId),
    );
    await touch(tx, actor, found.workbookId);
  });
}

/** Turns the public read-only link on or off. A new link every time, so off kills the old one for good. */
export async function setShared(
  db: DbOrTx,
  actor: Actor,
  workbookId: string,
  shared: boolean,
) {
  const found = await requireWorkbook(db, actor, workbookId);
  if (shared === (found.shareId !== null)) return found.shareId;
  const shareId = shared ? randomBytes(18).toString("base64url") : null;
  await db.update(workbook).set({ shareId }).where(eq(workbook.id, found.id));
  return shareId;
}

/** The sheet behind a public link, for anyone who has the link. */
export async function getSharedWorkbook(db: DbOrTx, shareId: string) {
  const [found] = await db
    .select()
    .from(workbook)
    .where(eq(workbook.shareId, shareId));
  if (!found) throw notFound("Sheet");
  const data = await workbookData(db, found);
  return {
    title: data.title,
    updatedAt: data.updatedAt,
    tabs: data.tabs.map(({ id: _id, position: _position, ...rest }) => rest),
  };
}
