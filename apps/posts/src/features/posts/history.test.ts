import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { normalizeCopy } from "~/features/copies/copy";
import { updateNode } from "~/features/designs/editor-ops";
import { sampleRound } from "~/features/designs/samples";
import {
  editDesign,
  historyState,
  MAX_STEPS,
  stepDesign,
} from "~/features/posts/server/history";
import {
  addCopies,
  addDesigns,
  createPost,
  deleteCopy,
  getPost,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { post } from "~/platform/schema";

const workspaceId = randomUUID();
const fields = {
  title: "Spring sale",
  brand: "Acme",
  brief: "Invoicing for freelancers. 20% off every plan until April 30.",
  link: "https://acme.example/spring",
  languageId: null,
};
const sample = sampleRound(fields);
const base = sample.designs[0]!;
const first = base.nodes[0]!;

async function setup() {
  const row = await createPost(db, {
    ...fields,
    workspaceId,
    userId: randomUUID(),
  });
  const [designId] = await addDesigns(db, row.id, [base]);
  const [copyId] = await addCopies(db, row.id, [
    normalizeCopy(sample.copies[0]!),
  ]);
  return { postId: row.id, designId: designId!, copyId: copyId! };
}

async function load(postId: string, designId: string) {
  const detail = (await getPost(db, workspaceId, postId))!;
  return {
    spec: detail.designs.find((row) => row.id === designId)!.spec,
    copy: detail.copies[0]!,
  };
}

const moved = (x: number) => updateNode(base, first.id, { x });

beforeEach(async () => {
  await db.delete(post);
});

afterAll(async () => {
  await db.delete(post);
  await pool.end();
});

describe("design history", () => {
  it("undoes and redoes saved edits, in order", async () => {
    const { postId, designId } = await setup();
    await editDesign(db, postId, designId, { spec: moved(10) });
    await editDesign(db, postId, designId, { spec: moved(20) });

    const back = await stepDesign(db, postId, designId, "undo");
    expect(back?.spec.nodes[0]!.x).toBe(10);
    expect(back).toMatchObject({ canUndo: true, canRedo: true });
    await stepDesign(db, postId, designId, "undo");
    expect((await load(postId, designId)).spec.nodes[0]!.x).toBe(first.x);
    expect(await historyState(db, designId)).toEqual({
      canUndo: false,
      canRedo: true,
    });

    const again = await stepDesign(db, postId, designId, "redo");
    expect(again?.spec.nodes[0]!.x).toBe(10);
  });

  it("drops redo steps on a new edit and skips saves that change nothing", async () => {
    const { postId, designId } = await setup();
    await editDesign(db, postId, designId, { spec: moved(10) });
    await stepDesign(db, postId, designId, "undo");
    expect(await editDesign(db, postId, designId, { spec: base })).toEqual({
      canUndo: false,
      canRedo: true,
    });
    expect(await editDesign(db, postId, designId, { spec: moved(30) })).toEqual(
      {
        canUndo: true,
        canRedo: false,
      },
    );
  });

  it("undoes text edits of the copy together with the design", async () => {
    const { postId, designId, copyId } = await setup();
    const { copy } = await load(postId, designId);
    const value = normalizeCopy({ ...copy, headline: "Wrong headline" });
    await editDesign(db, postId, designId, { copy: { id: copyId, value } });
    expect((await load(postId, designId)).copy.headline).toBe("Wrong headline");

    const back = await stepDesign(db, postId, designId, "undo");
    expect(back?.copy).toMatchObject({
      id: copyId,
      value: { headline: copy.headline },
    });
    expect((await load(postId, designId)).copy.headline).toBe(copy.headline);

    await stepDesign(db, postId, designId, "redo");
    expect((await load(postId, designId)).copy.headline).toBe("Wrong headline");
  });

  it("restores only the design when the copy was deleted since", async () => {
    const { postId, designId, copyId } = await setup();
    const { copy } = await load(postId, designId);
    await editDesign(db, postId, designId, {
      spec: moved(10),
      copy: {
        id: copyId,
        value: normalizeCopy({ ...copy, headline: "Other" }),
      },
    });
    await deleteCopy(db, postId, copyId);
    const back = await stepDesign(db, postId, designId, "undo");
    expect(back?.copy).toBeNull();
    expect(back?.spec.nodes[0]!.x).toBe(first.x);
  });

  it(`keeps the last ${MAX_STEPS} steps`, async () => {
    const { postId, designId } = await setup();
    for (let i = 1; i <= MAX_STEPS + 5; i++) {
      await editDesign(db, postId, designId, { spec: moved(i) });
    }
    let steps = 0;
    while ((await historyState(db, designId)).canUndo) {
      await stepDesign(db, postId, designId, "undo");
      steps++;
    }
    expect(steps).toBe(MAX_STEPS);
    expect((await load(postId, designId)).spec.nodes[0]!.x).toBe(5);
  });

  it("does not touch a design of another post", async () => {
    const a = await setup();
    const b = await setup();
    expect(
      await editDesign(db, a.postId, b.designId, { spec: moved(10) }),
    ).toBeNull();
    expect(await stepDesign(db, a.postId, b.designId, "undo")).toBeNull();
  });
});
