import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { blockAdjust, cleanAdjust } from "~/features/designs/adjust";
import { sampleRound } from "~/features/designs/samples";
import { normalizeSpec } from "~/features/designs/spec";
import {
  addCopies,
  addDesigns,
  createPost,
  deleteDesign,
  duplicateDesign,
  getPost,
  listPosts,
  pick,
  updateDesign,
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

describe("designs", () => {
  it("changes a design in place and keeps clean hand edits", async () => {
    const id = await newPost();
    const [designId] = await addDesigns(db, id, sample.designs);
    const edited = normalizeSpec({
      ...sample.designs[0]!,
      name: "Moved",
      adjust: {
        all: {
          headline: { x: 4.04, y: -2, scale: 1.2, hidden: false },
          // Changes nothing, so it is dropped.
          kicker: { x: 0, y: 0, scale: 1, hidden: false },
        },
        "instagram-story": {
          headline: { x: 0, y: 0, scale: 1, hidden: false },
        },
      },
    });
    expect(await updateDesign(db, id, designId!, edited)).not.toBeNull();
    const saved = (await load(id)).designs.find((row) => row.id === designId)!;
    expect(saved.spec.name).toBe("Moved");
    expect(saved.spec.adjust?.all).toEqual({
      headline: { x: 4, y: -2, scale: 1.2, hidden: false },
    });
    // A story edit that resets the block still overrides the edit for all sizes.
    expect(saved.spec.adjust?.["instagram-story"]?.headline?.x).toBe(0);
  });

  it("does not change a design of another post", async () => {
    const a = await newPost();
    const b = await newPost();
    const [designB] = await addDesigns(db, b, sample.designs);
    expect(await updateDesign(db, a, designB!, sample.designs[1]!)).toBeNull();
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

describe("hand edits", () => {
  it("lets a size override the edit for all sizes", () => {
    const adjust = {
      all: { headline: { x: 5, y: 0, scale: 1, hidden: false } },
      "instagram-story": {
        headline: { x: 0, y: 3, scale: 0.8, hidden: false },
      },
    };
    expect(blockAdjust(adjust, "instagram-square", "headline").x).toBe(5);
    expect(blockAdjust(adjust, "instagram-story", "headline")).toEqual({
      x: 0,
      y: 3,
      scale: 0.8,
      hidden: false,
    });
    expect(blockAdjust(adjust, undefined, "cta").scale).toBe(1);
  });

  it("drops edits it cannot read", () => {
    expect(cleanAdjust({ all: { headline: { x: 500 } } })).toBeUndefined();
    expect(cleanAdjust({ nowhere: {} })).toBeUndefined();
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
