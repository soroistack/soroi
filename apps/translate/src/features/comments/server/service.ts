import type { ChangeActor } from "~/features/translations/server/apply-changes";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { keyComment } from "~/features/comments/server/schema";
import { translationKey } from "~/features/translations/server/schema";

export async function listComments(db: DbOrTx, keyId: string) {
  return db
    .select({
      id: keyComment.id,
      body: keyComment.body,
      source: keyComment.source,
      tokenName: keyComment.tokenName,
      authorId: keyComment.authorId,
      authorName: user.name,
      createdAt: keyComment.createdAt,
    })
    .from(keyComment)
    .leftJoin(user, eq(user.id, keyComment.authorId))
    .where(eq(keyComment.keyId, keyId))
    .orderBy(asc(keyComment.createdAt));
}

export async function addComment(
  db: DbOrTx,
  input: { projectId: string; key: string; body: string; actor: ChangeActor },
) {
  const [found] = await db
    .select({ id: translationKey.id })
    .from(translationKey)
    .where(
      and(
        eq(translationKey.projectId, input.projectId),
        eq(translationKey.key, input.key),
      ),
    );
  if (!found) return { ok: false as const };
  const [comment] = await db
    .insert(keyComment)
    .values({
      projectId: input.projectId,
      keyId: found.id,
      body: input.body,
      source: input.actor.source,
      authorId: input.actor.userId,
      tokenName: input.actor.tokenName ?? null,
    })
    .returning({ id: keyComment.id });
  return { ok: true as const, id: comment?.id ?? "" };
}

// People delete only their own comments. Comments made with a token belong to the token's creator.
export async function deleteComment(
  db: DbOrTx,
  input: { projectId: string; id: string; userId: string },
) {
  const deleted = await db
    .delete(keyComment)
    .where(
      and(
        eq(keyComment.id, input.id),
        eq(keyComment.projectId, input.projectId),
        eq(keyComment.authorId, input.userId),
      ),
    )
    .returning({ id: keyComment.id });
  return deleted.length > 0;
}
