import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  addComment,
  deleteComment,
  listComments,
} from "~/features/comments/server/service";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { getKeyDetail } from "~/features/translations/server/queries";
import { db, pool } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

let projectId = "";
let userId = "";

beforeEach(async () => {
  await resetDatabase();
  ({ projectId, userId } = await seedProject());
  await applyChanges(
    db,
    {
      projectId,
      actor: { userId, source: "web" },
      message: "Checkout texts",
      edits: [{ type: "createKey", key: "checkout.pay", description: "" }],
    },
    { createMissingKeys: true },
  );
});

afterAll(() => pool.end());

describe("comments", () => {
  it("adds comments to a key without a change set", async () => {
    const result = await addComment(db, {
      projectId,
      key: "checkout.pay",
      body: "Max 12 characters on mobile.",
      actor: { userId, source: "mcp", tokenName: "Claude" },
    });
    expect(result.ok).toBe(true);
    const detail = await getKeyDetail(db, projectId, "checkout.pay");
    expect(detail?.comments).toMatchObject([
      {
        body: "Max 12 characters on mobile.",
        source: "mcp",
        tokenName: "Claude",
        authorName: "Mari Maasikas",
      },
    ]);
    expect(detail?.history.map((row) => row.kind)).toEqual(["key_created"]);
  });

  it("refuses a comment on a missing key", async () => {
    const result = await addComment(db, {
      projectId,
      key: "nope",
      body: "Hello",
      actor: { userId, source: "web" },
    });
    expect(result.ok).toBe(false);
  });

  it("deletes only the author's own comment", async () => {
    const result = await addComment(db, {
      projectId,
      key: "checkout.pay",
      body: "Hello",
      actor: { userId, source: "web" },
    });
    if (!result.ok) throw new Error("comment failed");
    expect(
      await deleteComment(db, {
        projectId,
        id: result.id,
        userId: randomUUID(),
      }),
    ).toBe(false);
    expect(await deleteComment(db, { projectId, id: result.id, userId })).toBe(
      true,
    );
    const detail = await getKeyDetail(db, projectId, "checkout.pay");
    expect(detail?.key && (await listComments(db, detail.key.id))).toEqual([]);
  });
});
