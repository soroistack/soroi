import type { Actor } from "~/features/groups/server/access";
import type { Reaction } from "~/features/posts/server/schema";
import type { DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  badRequest,
  inYourGroups,
  notFound,
  requireGroup,
} from "~/features/groups/server/access";
import { group } from "~/features/groups/server/schema";
import { touchGroup } from "~/features/groups/server/service";
import { link } from "~/features/links/server/schema";
import { linkPreview } from "~/features/links/server/service";
import { media } from "~/features/media/server/schema";
import { authUser } from "~/features/members/server/auth-tables";
import { displayName } from "~/features/members/server/members";
import { canSeePost } from "~/features/posts/server/access";
import {
  comment,
  post,
  postGroup,
  reaction,
  REACTIONS,
} from "~/features/posts/server/schema";

export const PAGE_SIZE = 15;
export const MAX_TEXT = 2000;
export const MAX_COMMENT = 1000;

export type FeedCursor = { createdAt: Date; id: string };

async function namesOf(db: DbOrTx, userIds: string[]) {
  const ids = [...new Set(userIds)];
  if (!ids.length) return new Map<string, string>();
  const rows = await db
    .select({ id: authUser.id, name: authUser.name, email: authUser.email })
    .from(authUser)
    .where(inArray(authUser.id, ids));
  return new Map(rows.map((row) => [row.id, displayName(row)]));
}

// Everything a post card needs, for a page of post ids in feed order.
async function loadPosts(db: DbOrTx, actor: Actor, ids: string[]) {
  if (!ids.length) return [];
  const [posts, groups, links, files, reactions, comments] = await Promise.all([
    db.select().from(post).where(inArray(post.id, ids)),
    // Only the viewer's own groups: a post also in a group they are not in does not name it.
    db
      .select({ postId: postGroup.postId, id: group.id, name: group.name })
      .from(postGroup)
      .innerJoin(group, eq(group.id, postGroup.groupId))
      .where(
        and(
          inArray(postGroup.postId, ids),
          inYourGroups(postGroup.groupId, actor),
        ),
      )
      .orderBy(asc(group.name)),
    db
      .select({ link, postId: post.id })
      .from(post)
      .innerJoin(link, eq(link.id, post.linkId))
      .where(inArray(post.id, ids)),
    db
      .select({
        id: media.id,
        postId: media.postId,
        kind: media.kind,
        width: media.width,
        height: media.height,
        animated: media.animated,
      })
      .from(media)
      .where(inArray(media.postId, ids))
      .orderBy(asc(media.createdAt)),
    db
      .select()
      .from(reaction)
      .where(inArray(reaction.postId, ids))
      .orderBy(asc(reaction.createdAt)),
    db
      .select()
      .from(comment)
      .where(inArray(comment.postId, ids))
      .orderBy(asc(comment.createdAt)),
  ]);
  const names = await namesOf(db, [
    ...posts.map((row) => row.authorId),
    ...reactions.map((row) => row.userId),
    ...comments.map((row) => row.authorId),
  ]);
  const nameOf = (id: string) => names.get(id) ?? "Someone";
  const byId = new Map(posts.map((row) => [row.id, row]));
  return ids
    .map((id) => byId.get(id))
    .filter((row) => row !== undefined)
    .map((row) => {
      const card = links.find((item) => item.postId === row.id)?.link;
      const file = files.find((item) => item.postId === row.id);
      const mine = reactions.filter((item) => item.postId === row.id);
      return {
        id: row.id,
        text: row.text,
        createdAt: row.createdAt,
        author: { id: row.authorId, name: nameOf(row.authorId) },
        isMine: row.authorId === actor.userId,
        groups: groups
          .filter((item) => item.postId === row.id)
          .map((item) => ({ id: item.id, name: item.name })),
        link: card
          ? {
              id: card.id,
              url: card.url,
              provider: card.provider,
              title: card.title,
              description: card.description,
              siteName: card.siteName,
              author: card.author,
              isVideo: card.isVideo,
              image:
                card.imageWidth && card.imageHeight
                  ? { width: card.imageWidth, height: card.imageHeight }
                  : null,
            }
          : null,
        media: file
          ? {
              id: file.id,
              kind: file.kind,
              width: file.width,
              height: file.height,
              animated: file.animated,
            }
          : null,
        reactions: REACTIONS.map((emoji) => {
          const who = mine.filter((item) => item.emoji === emoji);
          return {
            emoji,
            count: who.length,
            mine: who.some((item) => item.userId === actor.userId),
            names: who.map((item) => nameOf(item.userId)),
          };
        }).filter((item) => item.count > 0),
        comments: comments
          .filter((item) => item.postId === row.id)
          .map((item) => ({
            id: item.id,
            text: item.text,
            createdAt: item.createdAt,
            author: { id: item.authorId, name: nameOf(item.authorId) },
            isMine: item.authorId === actor.userId,
          })),
      };
    });
}

export type FeedPost = Awaited<ReturnType<typeof loadPosts>>[number];

// The viewer's feed, newest first: posts in their groups, or in one of them.
export async function listFeed(
  db: DbOrTx,
  actor: Actor,
  input: {
    groupId?: string | null;
    cursor?: FeedCursor | null;
    limit?: number;
  },
) {
  const limit = Math.min(input.limit ?? PAGE_SIZE, 50);
  if (input.groupId) await requireGroup(db, actor, input.groupId);
  const inGroup = input.groupId
    ? sql`exists (select 1 from ${postGroup} where ${postGroup.postId} = ${post.id} and ${postGroup.groupId} = ${input.groupId})`
    : canSeePost(post.id, actor);
  const rows = await db
    .select({ id: post.id, createdAt: post.createdAt })
    .from(post)
    .where(
      and(
        inGroup,
        input.cursor
          ? sql`(${post.createdAt}, ${post.id}) < (${input.cursor.createdAt.toISOString()}::timestamptz, ${input.cursor.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(post.createdAt), desc(post.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    posts: await loadPosts(
      db,
      actor,
      page.map((row) => row.id),
    ),
    // Times show as "5 min" against this, so the server and the browser render the same text.
    now: new Date(),
    nextCursor:
      rows.length > limit && last
        ? { createdAt: last.createdAt, id: last.id }
        : null,
  };
}

export async function getPost(db: DbOrTx, actor: Actor, postId: string) {
  const [row] = await db
    .select({ id: post.id })
    .from(post)
    .where(and(eq(post.id, postId), canSeePost(post.id, actor)));
  if (!row) throw notFound("Post");
  const [found] = await loadPosts(db, actor, [postId]);
  return { post: found!, now: new Date() };
}

function cleanText(text: string, max: number) {
  return text.replace(/\r\n/g, "\n").trim().slice(0, max);
}

// Shares a caption with one link or one uploaded file to one or more of the viewer's groups.
export async function createPost(
  db: DbOrTx,
  actor: Actor,
  input: {
    groupIds: string[];
    text?: string;
    url?: string | null;
    mediaId?: string | null;
  },
) {
  const groupIds = [...new Set(input.groupIds)];
  if (!groupIds.length) throw badRequest("Pick at least one group.");
  for (const groupId of groupIds) await requireGroup(db, actor, groupId);
  const text = cleanText(input.text ?? "", MAX_TEXT);
  if (input.url && input.mediaId)
    throw badRequest("A post has a link or a file, not both.");
  if (!text && !input.url && !input.mediaId)
    throw badRequest("Add a link, a file or some text.");
  const card = input.url ? await linkPreview(db, input.url) : null;
  if (input.mediaId) {
    const [file] = await db
      .select({ id: media.id })
      .from(media)
      .where(
        and(
          eq(media.id, input.mediaId),
          eq(media.ownerId, actor.userId),
          isNull(media.postId),
        ),
      );
    if (!file) throw badRequest("Upload the file again.");
  }
  const made = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(post)
      .values({ authorId: actor.userId, text, linkId: card?.id ?? null })
      .returning({ id: post.id });
    await tx
      .insert(postGroup)
      .values(groupIds.map((groupId) => ({ postId: row!.id, groupId })));
    if (input.mediaId)
      await tx
        .update(media)
        .set({ postId: row!.id })
        .where(eq(media.id, input.mediaId));
    return row!;
  });
  for (const groupId of groupIds) await touchGroup(db, groupId);
  return made;
}

// Only the author deletes a post. Its file goes with the next media purge.
export async function deletePost(db: DbOrTx, actor: Actor, postId: string) {
  const [row] = await db
    .delete(post)
    .where(and(eq(post.id, postId), eq(post.authorId, actor.userId)))
    .returning({ id: post.id });
  if (!row) throw notFound("Post");
}

async function requireVisible(db: DbOrTx, actor: Actor, postId: string) {
  const [row] = await db
    .select({ id: post.id })
    .from(post)
    .where(and(eq(post.id, postId), canSeePost(post.id, actor)));
  if (!row) throw notFound("Post");
}

// Adds the reaction, or takes it back when the viewer already gave it.
export async function toggleReaction(
  db: DbOrTx,
  actor: Actor,
  postId: string,
  emoji: Reaction,
) {
  await requireVisible(db, actor, postId);
  const removed = await db
    .delete(reaction)
    .where(
      and(
        eq(reaction.postId, postId),
        eq(reaction.userId, actor.userId),
        eq(reaction.emoji, emoji),
      ),
    )
    .returning({ postId: reaction.postId });
  if (removed.length) return { on: false };
  await db
    .insert(reaction)
    .values({ postId, userId: actor.userId, emoji })
    .onConflictDoNothing();
  return { on: true };
}

export async function addComment(
  db: DbOrTx,
  actor: Actor,
  postId: string,
  rawText: string,
) {
  await requireVisible(db, actor, postId);
  const text = cleanText(rawText, MAX_COMMENT);
  if (!text) throw badRequest("Write a comment first.");
  const [row] = await db
    .insert(comment)
    .values({ postId, authorId: actor.userId, text })
    .returning({ id: comment.id });
  return row!;
}

// The comment's author deletes it, and so does the post's author.
export async function deleteComment(
  db: DbOrTx,
  actor: Actor,
  commentId: string,
) {
  const [row] = await db
    .select({
      id: comment.id,
      authorId: comment.authorId,
      postAuthor: post.authorId,
    })
    .from(comment)
    .innerJoin(post, eq(post.id, comment.postId))
    .where(and(eq(comment.id, commentId), canSeePost(post.id, actor)));
  if (!row) throw notFound("Comment");
  if (row.authorId !== actor.userId && row.postAuthor !== actor.userId)
    throw badRequest("You can delete only your own comments.");
  await db.delete(comment).where(eq(comment.id, commentId));
}
