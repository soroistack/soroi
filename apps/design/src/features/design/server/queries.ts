import type { DesignDocument, Token } from "~/features/design/design";
import type { DbOrTx } from "~/platform/db";
import { asc, desc, eq } from "drizzle-orm";
import {
  designChange,
  designToken,
  node,
  page,
} from "~/features/design/server/schema";
import { project } from "~/features/projects/server/schema";

export async function getDocument(
  db: DbOrTx,
  projectId: string,
): Promise<DesignDocument> {
  const [pages, nodes, tokens, [current]] = await Promise.all([
    db
      .select({ id: page.id, name: page.name, position: page.position })
      .from(page)
      .where(eq(page.projectId, projectId))
      .orderBy(asc(page.position)),
    db
      .select({
        id: node.id,
        pageId: node.pageId,
        parentId: node.parentId,
        position: node.position,
        type: node.type,
        name: node.name,
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
        props: node.props,
      })
      .from(node)
      .where(eq(node.projectId, projectId))
      .orderBy(asc(node.position)),
    db
      .select({
        kind: designToken.kind,
        name: designToken.name,
        value: designToken.value,
      })
      .from(designToken)
      .where(eq(designToken.projectId, projectId))
      .orderBy(asc(designToken.createdAt)),
    db
      .select({ version: project.version })
      .from(project)
      .where(eq(project.id, projectId)),
  ]);
  return {
    pages,
    nodes,
    tokens: tokens as Token[],
    version: current?.version ?? 0,
  };
}

export async function listChanges(db: DbOrTx, projectId: string, limit = 20) {
  return db
    .select({
      version: designChange.version,
      source: designChange.source,
      actor: designChange.actor,
      message: designChange.message,
      opCount: designChange.opCount,
      createdAt: designChange.createdAt,
    })
    .from(designChange)
    .where(eq(designChange.projectId, projectId))
    .orderBy(desc(designChange.version))
    .limit(limit);
}
