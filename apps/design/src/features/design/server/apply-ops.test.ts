import { beforeEach, describe, expect, it } from "vitest";
import { applyOps } from "~/features/design/server/apply-ops";
import { getDocument, listChanges } from "~/features/design/server/queries";
import { db } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

const editor = { source: "editor" as const, actor: "Mari Maasikas" };

function frame(id: string, pageId: string, parentId: string | null = null) {
  return {
    op: "create" as const,
    node: {
      id,
      pageId,
      parentId,
      position: 0,
      type: "frame" as const,
      name: id,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      props: {},
    },
  };
}

describe("applyOps", () => {
  beforeEach(resetDatabase);

  it("writes a batch, bumps the version and logs the change", async () => {
    const { projectId, pageId } = await seedProject();
    const result = await applyOps(
      db,
      projectId,
      [frame("cardaaaa", pageId), frame("rowaaaaa", pageId, "cardaaaa")],
      editor,
    );
    expect(result).toEqual({ ok: true, version: 1 });
    const doc = await getDocument(db, projectId);
    expect(doc.nodes.map((node) => [node.id, node.parentId])).toEqual(
      expect.arrayContaining([
        ["cardaaaa", null],
        ["rowaaaaa", "cardaaaa"],
      ]),
    );
    const [change] = await listChanges(db, projectId);
    expect(change).toMatchObject({ version: 1, source: "editor", opCount: 2 });
  });

  it("rejects the whole batch when one op does not fit", async () => {
    const { projectId, pageId } = await seedProject();
    await applyOps(
      db,
      projectId,
      [
        frame("cardaaaa", pageId),
        {
          ...frame("textaaaa", pageId, "cardaaaa"),
          node: { ...frame("textaaaa", pageId, "cardaaaa").node, type: "text" },
        },
      ],
      editor,
    );
    const result = await applyOps(
      db,
      projectId,
      [frame("newaaaaa", pageId), frame("badaaaaa", pageId, "textaaaa")],
      editor,
    );
    expect(result).toEqual({
      ok: false,
      error: "Only frames can hold layers. textaaaa is a text.",
    });
    const doc = await getDocument(db, projectId);
    expect(doc.nodes.map((node) => node.id).sort()).toEqual([
      "cardaaaa",
      "textaaaa",
    ]);
    expect(doc.version).toBe(1);
  });

  it("deletes a subtree and refuses to move a layer into itself", async () => {
    const { projectId, pageId } = await seedProject();
    await applyOps(
      db,
      projectId,
      [
        frame("cardaaaa", pageId),
        frame("rowaaaaa", pageId, "cardaaaa"),
        frame("cellaaaa", pageId, "rowaaaaa"),
      ],
      editor,
    );
    const loop = await applyOps(
      db,
      projectId,
      [{ op: "update", id: "cardaaaa", patch: { parentId: "cellaaaa" } }],
      editor,
    );
    expect(loop).toEqual({
      ok: false,
      error: "A layer cannot move into itself.",
    });
    await applyOps(db, projectId, [{ op: "delete", id: "rowaaaaa" }], editor);
    expect(
      (await getDocument(db, projectId)).nodes.map((node) => node.id),
    ).toEqual(["cardaaaa"]);
  });

  it("keeps at least one page", async () => {
    const { projectId, pageId } = await seedProject();
    expect(
      await applyOps(db, projectId, [{ op: "deletePage", id: pageId }], editor),
    ).toEqual({
      ok: false,
      error: "A project needs at least one page.",
    });
  });
});
