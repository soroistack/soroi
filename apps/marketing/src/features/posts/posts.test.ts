import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  generateFirstRound,
  iterateDesign,
  writeMoreCopies,
} from "~/features/ai/server/jobs";
import {
  claimJob,
  createPost,
  getPost,
  listPosts,
  pick,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { post } from "~/platform/schema";

// Runs against the test database with the demo generator: .env.test has no API key.
const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const userId = randomUUID();
const fields = {
  title: "Spring sale",
  brand: "Acme",
  brief: "Invoicing for freelancers. 20% off every plan until April 30.",
  link: "https://acme.example/spring",
};

async function newPost() {
  const row = await createPost(db, { ...fields, workspaceId, userId });
  return (await getPost(db, workspaceId, row.id))!;
}

beforeEach(async () => {
  await db.delete(post);
});

afterAll(async () => {
  await db.delete(post);
  await pool.end();
});

describe("AI jobs", () => {
  it("makes 4 designs and 4 copies in round 1, then frees the post", async () => {
    const detail = await newPost();
    // The request only starts the job. Awaiting it must not wait for the AI.
    const started = await generateFirstRound(db, detail);
    expect(started?.done).toBeInstanceOf(Promise);
    await started?.done;
    const after = (await getPost(db, workspaceId, detail.post.id))!;
    expect(after.designs).toHaveLength(4);
    expect(after.copies).toHaveLength(4);
    expect(after.designs.every((row) => row.round === 1)).toBe(true);
    expect(after.post.job).toBeNull();
    expect(after.post.jobError).toBeNull();
  });

  it("iterates a design into a newer round that points at it", async () => {
    const detail = await newPost();
    await (
      await generateFirstRound(db, detail)
    )?.done;
    const first = (await getPost(db, workspaceId, detail.post.id))!;
    const base = first.designs[0]!;
    await (
      await iterateDesign(db, first, base.id, "darker")
    )?.done;
    const after = (await getPost(db, workspaceId, detail.post.id))!;
    const round2 = after.designs.filter((row) => row.round === 2);
    expect(round2).toHaveLength(3);
    expect(
      round2.every(
        (row) => row.parentId === base.id && row.instruction === "darker",
      ),
    ).toBe(true);
    // The newest round comes first.
    expect(after.designs[0]!.round).toBe(2);
  });

  it("adds copies without touching the old ones", async () => {
    const detail = await newPost();
    await (
      await generateFirstRound(db, detail)
    )?.done;
    const first = (await getPost(db, workspaceId, detail.post.id))!;
    await (
      await writeMoreCopies(db, first, "shorter")
    )?.done;
    const after = (await getPost(db, workspaceId, detail.post.id))!;
    expect(after.copies).toHaveLength(7);
    expect(after.copies.slice(0, 4)).toEqual(first.copies);
  });

  it("runs one job per post at a time", async () => {
    const detail = await newPost();
    expect(await claimJob(db, detail.post.id, "copies")).toBe(true);
    expect(await generateFirstRound(db, detail)).toBeNull();
    expect((await getPost(db, workspaceId, detail.post.id))!.post.job).toBe(
      "copies",
    );
  });
});

describe("posts", () => {
  it("keeps posts inside their workspace", async () => {
    const detail = await newPost();
    expect(await getPost(db, otherWorkspace, detail.post.id)).toBeNull();
    expect((await listPosts(db, otherWorkspace)).posts).toHaveLength(0);
    expect((await listPosts(db, workspaceId)).posts).toHaveLength(1);
  });

  it("picks only designs and copies of the same post", async () => {
    const a = await newPost();
    const b = await newPost();
    await (
      await generateFirstRound(db, a)
    )?.done;
    await (
      await generateFirstRound(db, b)
    )?.done;
    const left = (await getPost(db, workspaceId, a.post.id))!;
    const right = (await getPost(db, workspaceId, b.post.id))!;
    expect(await pick(db, a.post.id, { designId: right.designs[0]!.id })).toBe(
      false,
    );
    expect(
      await pick(db, a.post.id, {
        designId: left.designs[1]!.id,
        copyId: left.copies[2]!.id,
      }),
    ).toBe(true);
    const listed = (await listPosts(db, workspaceId)).posts.find(
      (row) => row.id === a.post.id,
    )!;
    expect(listed.ready).toBe(true);
    expect(listed.spec).toEqual(left.designs[1]!.spec);
    expect(listed.copy?.headline).toBe(left.copies[2]!.headline);
  });
});
