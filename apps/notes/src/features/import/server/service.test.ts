import { randomUUID } from "node:crypto";
import type { DocNode } from "~/features/pages/doc";
import { eq } from "drizzle-orm";
import { afterAll, expect, it } from "vitest";
import {
  createImportedPages,
  fillImportedPages,
  knownPages,
} from "~/features/import/server/service";
import { page } from "~/features/pages/server/schema";
import {
  backlinksOf,
  getPage,
  listPages,
  savePage,
} from "~/features/pages/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const userId = randomUUID();

afterAll(async () => {
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
  await pool.end();
});

const doc = (text: string, link?: string): DocNode => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text },
        ...(link ? [{ type: "pageLink", attrs: { id: link } }] : []),
      ],
    },
  ],
});

it("a second import updates pages in place and keeps edits made here", async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  const modifiedAt = new Date("2025-03-01T10:00:00Z");
  const ids = ["files:Kodu/a.md", "files:Kodu/b.md"];
  const fill = (id: string, title: string, body: DocNode) =>
    fillImportedPages(db, workspaceId, userId, [{ id, title, doc: body }]);

  await createImportedPages(db, workspaceId, userId, {
    pages: [
      { id: a, importId: ids[0]!, title: "A", modifiedAt },
      { id: b, importId: ids[1]!, title: "B", modifiedAt },
    ],
  });
  expect(await fill(a, "A", doc("Esimene", b))).toEqual([]);
  expect(await fill(b, "B", doc("Teine"))).toEqual([]);
  expect((await backlinksOf(db, b)).map((row) => row.id)).toEqual([a]);
  // A synced app that saw the page empty reads it again only when the time changed.
  expect((await getPage(db, workspaceId, a)).page.updatedAt).toEqual(
    new Date(modifiedAt.getTime() + 1),
  );

  await savePage(db, workspaceId, userId, b, { doc: doc("Minu muudatus") });
  const known = await knownPages(db, workspaceId, userId, ids);
  expect(known.find((row) => row.id === a)?.edited).toBe(false);
  expect(known.find((row) => row.id === b)?.edited).toBe(true);

  expect(await fill(a, "A", doc("Esimene uuesti"))).toEqual([]);
  expect(await fill(b, "B", doc("Failist"))).toEqual([b]);
  expect((await getPage(db, workspaceId, a)).page.text).toBe("Esimene uuesti");
  expect((await getPage(db, workspaceId, b)).page.text).toBe("Minu muudatus");
  expect(await listPages(db, workspaceId)).toHaveLength(2);

  // A colleague's vault with the same name and file is another page. A Notion page is the same for all.
  const colleague = randomUUID();
  expect(await knownPages(db, workspaceId, colleague, ids)).toEqual([]);
  await createImportedPages(db, workspaceId, colleague, {
    pages: [{ id: randomUUID(), importId: ids[0]!, title: "A", modifiedAt }],
  });
  expect(await listPages(db, workspaceId)).toHaveLength(3);
  const notion = "notion:0123456789abcdef0123456789abcdef";
  await createImportedPages(db, workspaceId, userId, {
    pages: [{ id: randomUUID(), importId: notion, title: "N", modifiedAt }],
  });
  expect(await knownPages(db, workspaceId, colleague, [notion])).toEqual([
    expect.objectContaining({ importId: notion, edited: false }),
  ]);

  // Another workspace can neither see nor write the page.
  expect(await knownPages(db, randomUUID(), userId, ids)).toEqual([]);
  expect(
    await fillImportedPages(db, randomUUID(), userId, [
      { id: a, title: "X", doc: doc("X") },
    ]),
  ).toEqual([a]);
});
