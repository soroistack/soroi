import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { sampleRound, sampleVariants } from "~/features/designs/samples";
import {
  addCopies,
  addDesigns,
  cancelRequest,
  createPost,
  getPost,
  listOpenRequests,
  listPosts,
  openRequest,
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

describe("requests", () => {
  it("closes a first-round request only when designs and copies are in", async () => {
    const id = await newPost();
    await openRequest(db, id, {
      kind: "designs",
      instruction: "",
      designId: null,
    });
    await addDesigns(db, id, sample.designs);
    expect((await load(id)).post.request?.kind).toBe("designs");
    await addCopies(db, id, sample.copies);
    expect((await load(id)).post.request).toBeNull();
  });

  it("closes a variants request with the new round", async () => {
    const id = await newPost();
    const [baseId] = await addDesigns(db, id, sample.designs);
    await openRequest(db, id, {
      kind: "variants",
      instruction: "darker",
      designId: baseId!,
    });
    await addCopies(db, id, sample.copies);
    expect((await load(id)).post.request?.kind).toBe("variants");
    await addDesigns(db, id, sampleVariants(sample.designs[0]!), {
      parentId: baseId,
      instruction: "darker",
    });
    const after = await load(id);
    expect(after.post.request).toBeNull();
    expect(after.designs[0]!.round).toBe(2);
    expect(after.designs[0]!.parentId).toBe(baseId);
  });

  it("replaces an open request and can cancel it", async () => {
    const id = await newPost();
    await openRequest(db, id, {
      kind: "copies",
      instruction: "shorter",
      designId: null,
    });
    await openRequest(db, id, {
      kind: "copies",
      instruction: "mention the trial",
      designId: null,
    });
    expect((await load(id)).post.request?.instruction).toBe(
      "mention the trial",
    );
    await cancelRequest(db, id);
    expect((await load(id)).post.request).toBeNull();
  });

  it("lists open requests with what the agent needs, per workspace", async () => {
    const id = await newPost();
    const [baseId] = await addDesigns(db, id, sample.designs);
    await addCopies(db, id, sample.copies);
    await openRequest(db, id, {
      kind: "variants",
      instruction: "bolder",
      designId: baseId!,
    });
    const [open] = await listOpenRequests(db, workspaceId);
    expect(open?.kind).toBe("variants");
    expect(open?.base_design?.id).toBe(baseId);
    expect(open?.post.brief).toBe(fields.brief);
    expect(open?.copies).toHaveLength(4);
    expect(await listOpenRequests(db, otherWorkspace)).toHaveLength(0);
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
