import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, inArray, max } from "drizzle-orm";
import {
  getLanguage,
  listLanguages,
} from "~/features/languages/server/service";
import { copy, design, post } from "~/features/posts/server/schema";

export interface PostFields {
  title: string;
  brand: string;
  brief: string;
  link: string;
  languageId: string | null;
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
  const [designs, copies, counts, languages] = await Promise.all([
    db
      .select({ id: design.id, postId: design.postId, spec: design.spec })
      .from(design)
      .where(inArray(design.postId, ids))
      .orderBy(asc(design.round), asc(design.createdAt), asc(design.id)),
    db
      .select({
        id: copy.id,
        postId: copy.postId,
        headline: copy.headline,
        body: copy.body,
        cta: copy.cta,
        kicker: copy.kicker,
        points: copy.points,
      })
      .from(copy)
      .where(inArray(copy.postId, ids))
      .orderBy(asc(copy.createdAt), asc(copy.id)),
    db
      .select({ postId: design.postId, designs: count() })
      .from(design)
      .where(inArray(design.postId, ids))
      .groupBy(design.postId),
    listLanguages(db, workspaceId),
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
        ready: Boolean(row.pickedDesignId && row.pickedCopyId),
        designCount:
          counts.find((item) => item.postId === row.id)?.designs ?? 0,
        spec: shown?.spec ?? null,
        copy: text
          ? {
              headline: text.headline,
              body: text.body,
              cta: text.cta,
              kicker: text.kicker,
              points: text.points,
            }
          : null,
        language: languages.find((item) => item.id === row.languageId) ?? null,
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
      .orderBy(desc(design.round), asc(design.createdAt), asc(design.id)),
    db
      .select()
      .from(copy)
      .where(eq(copy.postId, postId))
      .orderBy(asc(copy.createdAt), asc(copy.id)),
  ]);
  const language = row.languageId
    ? await getLanguage(db, workspaceId, row.languageId)
    : null;
  return {
    post: row,
    language,
    designs: designs.map(({ postId: _postId, ...item }) => item),
    copies: copies.map(({ postId: _postId, ...item }) => item),
  };
}

export type PostDetail = NonNullable<Awaited<ReturnType<typeof getPost>>>;

export async function createPost(
  db: DbOrTx,
  input: PostFields & { id?: string; workspaceId: string; userId: string },
) {
  const [row] = await db
    .insert(post)
    .values({
      id: input.id,
      workspaceId: input.workspaceId,
      createdBy: input.userId,
      title: input.title,
      brand: input.brand,
      brief: input.brief,
      languageId: input.languageId,
      link: input.link,
    })
    .onConflictDoNothing({ target: post.id })
    .returning();
  if (row) return row;
  const { id, workspaceId, title, brand, brief, languageId, link } = input;
  const saved = await updatePost(db, workspaceId, id!, {
    title,
    brand,
    brief,
    languageId,
    link,
  });
  if (!saved)
    throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
  return saved;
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
    .returning();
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
      specs.map((spec, index) => ({
        postId,
        round,
        spec,
        createdAt: inOrder(index),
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
    .values(
      copies.map((item, index) => ({
        postId,
        ...item,
        createdAt: inOrder(index),
      })),
    )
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

// Rows of one insert get one millisecond each, in list order. With one shared time, Postgres
// returns them in storage order, and an update moves a row to the end.
function inOrder(index: number) {
  return new Date(Date.now() + index);
}

export async function touch(db: DbOrTx, postId: string) {
  await db
    .update(post)
    .set({ updatedAt: new Date() })
    .where(eq(post.id, postId));
}

// A copy in a new round, so the original stays as it was.
export async function duplicateDesign(
  db: DbOrTx,
  postId: string,
  designId: string,
) {
  const [row] = await db
    .select({ spec: design.spec })
    .from(design)
    .where(and(eq(design.id, designId), eq(design.postId, postId)));
  if (!row) return null;
  const [id] = await addDesigns(
    db,
    postId,
    [{ ...row.spec, name: `${row.spec.name} copy`.slice(0, 40) }],
    { parentId: designId, instruction: "copy" },
  );
  return id ?? null;
}

export async function deleteDesign(
  db: DbOrTx,
  postId: string,
  designId: string,
) {
  await db
    .delete(design)
    .where(and(eq(design.id, designId), eq(design.postId, postId)));
  await db
    .update(post)
    .set({ pickedDesignId: null })
    .where(and(eq(post.id, postId), eq(post.pickedDesignId, designId)));
}
