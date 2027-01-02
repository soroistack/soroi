import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";

export type PostCopy = {
  id: string;
  headline: string;
  body: string;
  cta: string;
};

export type LinkedPost = {
  id: string;
  title: string;
  link: string;
  pickedCopyId: string | null;
  copies: PostCopy[];
};

// Soroi Posts owns these tables and grants Ads read access to a few columns (apps/posts/scripts/release.ts).
// Without the grant or the schema, Ads shows no posts instead of failing.
export async function listPosts(
  db: DbOrTx,
  workspaceId: string,
): Promise<LinkedPost[]> {
  try {
    const posts = await db.execute<{
      id: string;
      title: string;
      link: string;
      picked_copy_id: string | null;
    }>(
      sql`select id, title, link, picked_copy_id from posts.post where workspace_id = ${workspaceId} order by updated_at desc limit 50`,
    );
    if (posts.rows.length === 0) return [];
    const ids = posts.rows.map((row) => row.id);
    const copies = await db.execute<PostCopy & { post_id: string }>(
      sql`select id, post_id, headline, body, cta from posts.copy where post_id in ${ids} order by created_at`,
    );
    return posts.rows.map((row) => ({
      id: row.id,
      title: row.title,
      link: row.link,
      pickedCopyId: row.picked_copy_id,
      copies: copies.rows
        .filter((copy) => copy.post_id === row.id)
        .map((copy) => ({
          id: copy.id,
          headline: copy.headline,
          body: copy.body,
          cta: copy.cta,
        })),
    }));
  } catch (error) {
    console.error("Reading Soroi Posts failed", error);
    return [];
  }
}

export async function findPostCopy(
  db: DbOrTx,
  workspaceId: string,
  postId: string,
  copyId?: string,
) {
  const post = (await listPosts(db, workspaceId)).find(
    (row) => row.id === postId,
  );
  const copy = post?.copies.find(
    (row) => row.id === (copyId ?? post.pickedCopyId ?? post.copies[0]?.id),
  );
  if (!post || !copy) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such post or copy in Soroi Posts.",
    });
  }
  return { post, copy };
}
