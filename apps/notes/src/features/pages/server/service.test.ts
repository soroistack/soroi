import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { page } from "~/features/pages/server/schema";
import { createPage, getPage } from "~/features/pages/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const userId = randomUUID();

afterAll(async () => {
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
  await pool.end();
});

describe("createPage", () => {
  it("keeps the id the browser picked", async () => {
    const id = randomUUID();
    const created = await createPage(db, workspaceId, userId, "Plan", null, id);
    expect(created.id).toBe(id);
    const found = await getPage(db, workspaceId, id);
    expect(found.page.title).toBe("Plan");
  });

  it("makes its own id without one", async () => {
    const created = await createPage(db, workspaceId, userId, "");
    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("refuses an id that is taken", async () => {
    const id = randomUUID();
    await createPage(db, workspaceId, userId, "First", null, id);
    await expect(
      createPage(db, workspaceId, userId, "Second", null, id),
    ).rejects.toThrow();
  });
});
