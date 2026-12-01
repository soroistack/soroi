import type { DesignSpec } from "~/features/designs/spec";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { postType } from "~/features/post-types/server/schema";

// The post types a post with this language can start from: the language's own and the shared ones.
export function listPostTypes(
  db: DbOrTx,
  workspaceId: string,
  languageId?: string | null,
) {
  const scope =
    languageId === undefined
      ? undefined
      : languageId === null
        ? isNull(postType.languageId)
        : or(eq(postType.languageId, languageId), isNull(postType.languageId));
  return db
    .select()
    .from(postType)
    .where(and(eq(postType.workspaceId, workspaceId), scope))
    .orderBy(asc(postType.name));
}

export async function getPostType(db: DbOrTx, workspaceId: string, id: string) {
  const [row] = await db
    .select()
    .from(postType)
    .where(and(eq(postType.id, id), eq(postType.workspaceId, workspaceId)));
  return row ?? null;
}

export async function createPostType(
  db: DbOrTx,
  input: {
    workspaceId: string;
    languageId: string | null;
    name: string;
    spec: DesignSpec;
  },
) {
  const [row] = await db
    .insert(postType)
    .values({
      ...input,
      spec: { ...input.spec, name: input.name.slice(0, 40) },
    })
    .returning();
  if (!row) throw new Error("Post type insert returned nothing");
  return row;
}

export async function deletePostType(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  await db
    .delete(postType)
    .where(and(eq(postType.id, id), eq(postType.workspaceId, workspaceId)));
}
