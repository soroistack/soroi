import type { NodeType, Op } from "~/features/design/design";
import type { DbOrTx } from "~/platform/db";
import { and, eq, sql } from "drizzle-orm";
import {
  designChange,
  designToken,
  node,
  page,
} from "~/features/design/server/schema";
import { publishVersion } from "~/features/live/server/live-bus";
import { project } from "~/features/projects/server/schema";

export type ChangeSource = {
  source: "editor" | "mcp" | "seed";
  actor: string;
  message?: string;
};

type Shape = {
  id: string;
  type: NodeType;
  parentId: string | null;
  pageId: string;
};

export type ApplyResult =
  | { ok: true; version: number }
  | { ok: false; error: string };

// The only write path for pages, nodes and tokens. It checks the whole batch first, then
// writes it in one transaction and bumps the project version, so open editors reload.
export async function applyOps(
  db: DbOrTx,
  projectId: string,
  ops: Op[],
  change: ChangeSource,
): Promise<ApplyResult> {
  if (ops.length === 0)
    return { ok: false, error: "Send at least one change." };
  const result = await db.transaction(async (tx) => {
    // The row lock makes saves to one project run one at a time.
    const [locked] = await tx
      .select({ version: project.version })
      .from(project)
      .where(eq(project.id, projectId))
      .for("update");
    if (!locked) return { ok: false as const, error: "Project not found." };

    const pages = new Set(
      (
        await tx
          .select({ id: page.id })
          .from(page)
          .where(eq(page.projectId, projectId))
      ).map((row) => row.id),
    );
    const shapes = new Map<string, Shape>(
      (
        await tx
          .select({
            id: node.id,
            type: node.type,
            parentId: node.parentId,
            pageId: node.pageId,
          })
          .from(node)
          .where(eq(node.projectId, projectId))
      ).map((row) => [row.id, row]),
    );

    const error = checkOps(ops, pages, shapes);
    if (error) return { ok: false as const, error };

    for (const op of ops) await writeOp(tx, projectId, op);

    const version = locked.version + 1;
    await tx
      .update(project)
      .set({ version, updatedAt: new Date() })
      .where(eq(project.id, projectId));
    await tx.insert(designChange).values({
      projectId,
      version,
      source: change.source,
      actor: change.actor,
      message: change.message ?? null,
      opCount: ops.length,
    });
    return { ok: true as const, version };
  });
  if (result.ok) publishVersion(projectId, result.version);
  return result;
}

// Checks the batch against the current tree. It updates `shapes` and `pages` as it goes,
// so a later op can use a node or page that an earlier op makes.
function checkOps(ops: Op[], pages: Set<string>, shapes: Map<string, Shape>) {
  for (const op of ops) {
    switch (op.op) {
      case "create": {
        if (shapes.has(op.node.id)) return `Node ${op.node.id} exists.`;
        if (!pages.has(op.node.pageId))
          return `Page ${op.node.pageId} is not in this project.`;
        const parentError = checkParent(
          op.node.parentId,
          op.node.pageId,
          shapes,
        );
        if (parentError) return parentError;
        shapes.set(op.node.id, {
          id: op.node.id,
          type: op.node.type,
          parentId: op.node.parentId,
          pageId: op.node.pageId,
        });
        break;
      }
      case "update": {
        const current = shapes.get(op.id);
        if (!current) return `Node ${op.id} does not exist.`;
        const next = { ...current, ...pickShape(op.patch) };
        if (op.patch.pageId !== undefined && !pages.has(op.patch.pageId))
          return `Page ${op.patch.pageId} is not in this project.`;
        if (op.patch.parentId !== undefined || op.patch.pageId !== undefined) {
          const parentError = checkParent(next.parentId, next.pageId, shapes);
          if (parentError) return parentError;
          if (next.parentId && isInside(shapes, next.parentId, op.id))
            return "A layer cannot move into itself.";
        }
        shapes.set(op.id, next);
        break;
      }
      case "delete": {
        if (!shapes.has(op.id)) return `Node ${op.id} does not exist.`;
        for (const id of subtree(shapes, op.id)) shapes.delete(id);
        break;
      }
      case "createPage":
        if (pages.has(op.id)) return `Page ${op.id} exists.`;
        pages.add(op.id);
        break;
      case "renamePage":
        if (!pages.has(op.id)) return `Page ${op.id} does not exist.`;
        break;
      case "deletePage":
        if (!pages.has(op.id)) return `Page ${op.id} does not exist.`;
        if (pages.size === 1) return "A project needs at least one page.";
        pages.delete(op.id);
        for (const shape of shapes.values())
          if (shape.pageId === op.id) shapes.delete(shape.id);
        break;
      case "setToken":
      case "deleteToken":
        break;
    }
  }
  return null;
}

function pickShape(patch: Partial<Shape>) {
  const shape: Partial<Shape> = {};
  if (patch.type !== undefined) shape.type = patch.type;
  if (patch.parentId !== undefined) shape.parentId = patch.parentId;
  if (patch.pageId !== undefined) shape.pageId = patch.pageId;
  return shape;
}

function checkParent(
  parentId: string | null,
  pageId: string,
  shapes: Map<string, Shape>,
) {
  if (parentId === null) return null;
  const parent = shapes.get(parentId);
  if (!parent) return `Parent ${parentId} does not exist.`;
  if (parent.type !== "frame")
    return `Only frames can hold layers. ${parentId} is a ${parent.type}.`;
  if (parent.pageId !== pageId)
    return "A layer must be on the same page as its parent.";
  return null;
}

function isInside(
  shapes: Map<string, Shape>,
  nodeId: string,
  ancestorId: string,
) {
  let current: string | null = nodeId;
  while (current) {
    if (current === ancestorId) return true;
    current = shapes.get(current)?.parentId ?? null;
  }
  return false;
}

function subtree(shapes: Map<string, Shape>, id: string) {
  const ids = [id];
  for (let index = 0; index < ids.length; index++) {
    for (const shape of shapes.values())
      if (shape.parentId === ids[index]) ids.push(shape.id);
  }
  return ids;
}

async function writeOp(tx: DbOrTx, projectId: string, op: Op) {
  switch (op.op) {
    case "create":
      await tx.insert(node).values({ ...op.node, projectId });
      return;
    case "update": {
      if (Object.keys(op.patch).length === 0) return;
      await tx
        .update(node)
        .set({ ...op.patch, updatedAt: new Date() })
        .where(and(eq(node.id, op.id), eq(node.projectId, projectId)));
      return;
    }
    case "delete": {
      // Deletes the node and every row whose chain of parents reaches it.
      await tx.execute(sql`
        with recursive tree as (
          select id from ${node} where id = ${op.id} and project_id = ${projectId}
          union all
          select n.id from ${node} n join tree on n.parent_id = tree.id
        )
        delete from ${node} where id in (select id from tree)`);
      return;
    }
    case "setToken":
      await tx
        .insert(designToken)
        .values({
          projectId,
          kind: op.token.kind,
          name: op.token.name,
          value: op.token.value,
        })
        .onConflictDoUpdate({
          target: [designToken.projectId, designToken.kind, designToken.name],
          set: { value: op.token.value },
        });
      return;
    case "deleteToken":
      await tx
        .delete(designToken)
        .where(
          and(
            eq(designToken.projectId, projectId),
            eq(designToken.kind, op.kind),
            eq(designToken.name, op.name),
          ),
        );
      return;
    case "createPage": {
      const [last] = await tx
        .select({ max: sql<number>`coalesce(max(${page.position}), -1)` })
        .from(page)
        .where(eq(page.projectId, projectId));
      await tx.insert(page).values({
        id: op.id,
        projectId,
        name: op.name,
        position: Number(last?.max ?? -1) + 1,
      });
      return;
    }
    case "renamePage":
      await tx
        .update(page)
        .set({ name: op.name })
        .where(and(eq(page.id, op.id), eq(page.projectId, projectId)));
      return;
    case "deletePage":
      await tx
        .delete(page)
        .where(and(eq(page.id, op.id), eq(page.projectId, projectId)));
      return;
  }
}
