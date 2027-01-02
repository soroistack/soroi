import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { withFrames } from "~/features/designs/layout";
import { sampleRound } from "~/features/designs/samples";
import { normalizeSpec } from "~/features/designs/spec";
import { editDesign } from "~/features/posts/server/history";
import {
  addCopies,
  addDesigns,
  createPost,
  deleteDesign,
  duplicateDesign,
  getPost,
  listPosts,
  pick,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { post } from "~/platform/schema";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const userId = randomUUID();
const fields = {
  title: "Spring sale",
  brand: "Acme",
  brief: "Invoicing for freelancers. 20% off every plan until April 30.",
  link: "https://acme.example/spring",
  languageId: null,
};
const sample = sampleRound(fields);

async function newPost() {
  const row = await createPost(db, { ...fields, workspaceId, userId });
  return row.id;
}

async function load(id: string) {
  return (await getPost(db, workspaceId, id))!;
}

beforeEach(async () => {
  await db.delete(post);
});

afterAll(async () => {
  await db.delete(post);
  await pool.end();
});

it("keeps one post when a save is sent again", async () => {
  const input = { ...fields, id: randomUUID(), workspaceId, userId };
  await createPost(db, input);
  await createPost(db, { ...input, title: "Summer sale" });
  expect((await listPosts(db, workspaceId)).posts).toMatchObject([
    { id: input.id, title: "Summer sale" },
  ]);
  await expect(
    createPost(db, { ...input, workspaceId: otherWorkspace }),
  ).rejects.toThrow("No such post.");
});

describe("designs", () => {
  it("changes a design in place, with a size laid out by hand", async () => {
    const id = await newPost();
    const [designId] = await addDesigns(db, id, sample.designs);
    const base = sample.designs[0]!;
    const headline = base.nodes.find(
      (node) => node.type === "text" && node.bind === "headline",
    )!;
    const edited = withFrames(
      withFrames(base, base.base, {
        [headline.id]: { x: 40, y: 40, w: 1000, h: 300, size: 140 },
      }),
      "instagram-story",
      { [headline.id]: { x: 60, y: 500, w: 960, h: 300, size: 120 } },
    );
    expect(
      await editDesign(db, id, designId!, { spec: normalizeSpec(edited) }),
    ).not.toBeNull();
    const saved = (await load(id)).designs.find((row) => row.id === designId)!;
    const node = saved.spec.nodes.find((item) => item.id === headline.id)!;
    expect(node.x).toBe(40);
    expect(saved.spec.sizes["instagram-story"]?.[headline.id]?.y).toBe(500);
  });

  it("does not change a design of another post", async () => {
    const a = await newPost();
    const b = await newPost();
    const [designB] = await addDesigns(db, b, sample.designs);
    expect(
      await editDesign(db, a, designB!, { spec: sample.designs[1]! }),
    ).toBeNull();
  });

  it("duplicates into a new round and deletes", async () => {
    const id = await newPost();
    const [first] = await addDesigns(db, id, sample.designs);
    await pick(db, id, { designId: first! });
    const copyId = await duplicateDesign(db, id, first!);
    const after = await load(id);
    const copy = after.designs.find((row) => row.id === copyId)!;
    expect(copy.round).toBe(2);
    expect(copy.parentId).toBe(first);
    await deleteDesign(db, id, first!);
    const gone = await load(id);
    expect(gone.designs.some((row) => row.id === first)).toBe(false);
    expect(gone.post.pickedDesignId).toBeNull();
  });
});

describe("posts", () => {
  it("keeps posts inside their workspace", async () => {
    const id = await newPost();
    expect(await getPost(db, otherWorkspace, id)).toBeNull();
    expect((await listPosts(db, otherWorkspace)).posts).toHaveLength(0);
    expect((await listPosts(db, workspaceId)).posts).toHaveLength(1);
  });

  it("picks only designs and copies of the same post", async () => {
    const a = await newPost();
    const b = await newPost();
    const designsA = await addDesigns(db, a, sample.designs);
    const copiesA = await addCopies(db, a, sample.copies);
    const designsB = await addDesigns(db, b, sample.designs);
    expect(await pick(db, a, { designId: designsB[0]! })).toBe(false);
    expect(
      await pick(db, a, { designId: designsA[1]!, copyId: copiesA[2]! }),
    ).toBe(true);
    const listed = (await listPosts(db, workspaceId)).posts.find(
      (row) => row.id === a,
    )!;
    expect(listed.ready).toBe(true);
    expect(listed.spec).toEqual(sample.designs[1]);
    expect(listed.copy?.headline).toBe(sample.copies[2]!.headline);
  });
});
