import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { PostJob } from "~/features/posts/post-job";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  max,
  or,
  sql,
} from "drizzle-orm";
import { copy, design, post } from "~/features/posts/server/schema";

// A job that runs longer than this died with the server. A new job may replace it.
export const JOB_TIMEOUT_MS = 5 * 60_000;

export interface PostFields {
  title: string;
  brand: string;
  brief: string;
  link: string;
}

function liveJob(row: { job: PostJob | null; updatedAt: Date }, now: Date) {
  return row.job && now.getTime() - row.updatedAt.getTime() < JOB_TIMEOUT_MS
    ? row.job
    : null;
}

export async function listPosts(db: DbOrTx, workspaceId: string) {
  const now = new Date();
  const posts = await db
    .select()
    .from(post)
    .where(eq(post.workspaceId, workspaceId))
    .orderBy(desc(post.updatedAt));
  const ids = posts.map((row) => row.id);
  if (ids.length === 0) return { posts: [], now };
  const [designs, copies, counts] = await Promise.all([
    db
      .select({ id: design.id, postId: design.postId, spec: design.spec })
      .from(design)
      .where(inArray(design.postId, ids))
      .orderBy(asc(design.round), asc(design.createdAt)),
    db
      .select({
        id: copy.id,
        postId: copy.postId,
        headline: copy.headline,
        body: copy.body,
        cta: copy.cta,
      })
      .from(copy)
      .where(inArray(copy.postId, ids))
      .orderBy(asc(copy.createdAt)),
    db
      .select({ postId: design.postId, designs: count() })
      .from(design)
      .where(inArray(design.postId, ids))
      .groupBy(design.postId),
  ]);
  return {
    now,
    posts: posts.map((row) => {
      // The card shows the picked design and copy, else the first ones.
      const own = designs.filter((item) => item.postId === row.id);
      const ownCopies = copies.filter((item) => item.postId === row.id);
      const shown =
        own.find((item) => item.id === row.pickedDesignId) ?? own[0] ?? null;
      const text =
        ownCopies.find((item) => item.id === row.pickedCopyId) ??
        ownCopies[0] ??
        null;
      return {
        id: row.id,
        title: row.title,
        brand: row.brand,
        link: row.link,
        updatedAt: row.updatedAt,
        job: liveJob(row, now),
        ready: Boolean(row.pickedDesignId && row.pickedCopyId),
        designCount:
          counts.find((item) => item.postId === row.id)?.designs ?? 0,
        spec: shown?.spec ?? null,
        copy: text
          ? { headline: text.headline, body: text.body, cta: text.cta }
          : null,
      };
    }),
  };
}

export async function getPost(db: DbOrTx, workspaceId: string, postId: string) {
  const [row] = await db
    .select()
    .from(post)
    .where(and(eq(post.id, postId), eq(post.workspaceId, workspaceId)));
  if (!row) return null;
  const [designs, copies] = await Promise.all([
    db
      .select()
      .from(design)
      .where(eq(design.postId, postId))
      .orderBy(desc(design.round), asc(design.createdAt)),
    db
      .select()
      .from(copy)
      .where(eq(copy.postId, postId))
      .orderBy(asc(copy.createdAt)),
  ]);
  const now = new Date();
  return {
    post: { ...row, job: liveJob(row, now) },
    designs: designs.map(({ postId: _postId, ...item }) => item),
    copies: copies.map(({ postId: _postId, ...item }) => item),
  };
}

export type PostDetail = NonNullable<Awaited<ReturnType<typeof getPost>>>;

export async function createPost(
  db: DbOrTx,
  input: PostFields & { workspaceId: string; userId: string },
) {
  const [row] = await db
    .insert(post)
    .values({
      workspaceId: input.workspaceId,
      createdBy: input.userId,
      title: input.title,
      brand: input.brand,
      brief: input.brief,
      link: input.link,
    })
    .returning();
  if (!row) throw new Error("Post insert returned nothing");
  return row;
}

export async function updatePost(
  db: DbOrTx,
  workspaceId: string,
  postId: string,
  fields: Partial<PostFields>,
) {
  const [row] = await db
    .update(post)
    .set({ ...fields, updatedAt: new Date() })
    .where(and(eq(post.id, postId), eq(post.workspaceId, workspaceId)))
    .returning({ id: post.id });
  return row ?? null;
}

export async function deletePost(
  db: DbOrTx,
  workspaceId: string,
  postId: string,
) {
  await db
    .delete(post)
    .where(and(eq(post.id, postId), eq(post.workspaceId, workspaceId)));
}

export async function addDesigns(
  db: DbOrTx,
  postId: string,
  specs: DesignSpec[],
  origin: { parentId?: string | null; instruction?: string | null } = {},
) {
  if (specs.length === 0) return [];
  const [last] = await db
    .select({ round: max(design.round) })
    .from(design)
    .where(eq(design.postId, postId));
  const round = (last?.round ?? 0) + 1;
  const rows = await db
    .insert(design)
    .values(
      specs.map((spec) => ({
        postId,
        round,
        spec,
        parentId: origin.parentId ?? null,
        instruction: origin.instruction?.trim() || null,
      })),
    )
    .returning({ id: design.id });
  await touch(db, postId);
  return rows.map((row) => row.id);
}

export async function addCopies(
  db: DbOrTx,
  postId: string,
  copies: CopyInput[],
) {
  if (copies.length === 0) return [];
  const rows = await db
    .insert(copy)
    .values(copies.map((item) => ({ postId, ...item })))
    .returning({ id: copy.id });
  await touch(db, postId);
  return rows.map((row) => row.id);
}

export async function updateCopy(
  db: DbOrTx,
  postId: string,
  copyId: string,
  fields: CopyInput,
) {
  const [row] = await db
    .update(copy)
    .set(fields)
    .where(and(eq(copy.id, copyId), eq(copy.postId, postId)))
    .returning({ id: copy.id });
  if (row) await touch(db, postId);
  return row ?? null;
}

export async function deleteCopy(db: DbOrTx, postId: string, copyId: string) {
  await db
    .delete(copy)
    .where(and(eq(copy.id, copyId), eq(copy.postId, postId)));
  await db
    .update(post)
    .set({ pickedCopyId: null })
    .where(and(eq(post.id, postId), eq(post.pickedCopyId, copyId)));
}

// Picks only a design or copy of the same post.
export async function pick(
  db: DbOrTx,
  postId: string,
  choice: { designId?: string; copyId?: string },
) {
  const set: {
    pickedDesignId?: string;
    pickedCopyId?: string;
    updatedAt: Date;
  } = { updatedAt: new Date() };
  if (choice.designId) {
    const [found] = await db
      .select({ id: design.id })
      .from(design)
      .where(and(eq(design.id, choice.designId), eq(design.postId, postId)));
    if (!found) return false;
    set.pickedDesignId = found.id;
  }
  if (choice.copyId) {
    const [found] = await db
      .select({ id: copy.id })
      .from(copy)
      .where(and(eq(copy.id, choice.copyId), eq(copy.postId, postId)));
    if (!found) return false;
    set.pickedCopyId = found.id;
  }
  await db.update(post).set(set).where(eq(post.id, postId));
  return true;
}

async function touch(db: DbOrTx, postId: string) {
  await db
    .update(post)
    .set({ updatedAt: new Date() })
    .where(eq(post.id, postId));
}

// Claims the post for one AI job. False when another job still runs.
export async function claimJob(db: DbOrTx, postId: string, job: PostJob) {
  const stale = new Date(Date.now() - JOB_TIMEOUT_MS);
  const rows = await db
    .update(post)
    .set({ job, jobError: null, updatedAt: new Date() })
    .where(
      and(eq(post.id, postId), or(isNull(post.job), lt(post.updatedAt, stale))),
    )
    .returning({ id: post.id });
  return rows.length > 0;
}

export async function finishJob(
  db: DbOrTx,
  postId: string,
  error: string | null,
) {
  await db
    .update(post)
    .set({ job: null, jobError: error, updatedAt: sql`now()` })
    .where(eq(post.id, postId));
}
