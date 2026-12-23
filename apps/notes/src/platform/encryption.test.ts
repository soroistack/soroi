import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Stored } from "@soroi/encryption";
import type { DocNode } from "~/features/pages/doc";
import { keysFromEnv, openBytes } from "@soroi/encryption";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPage,
  getPage,
  listPages,
  savePage,
  searchPages,
} from "~/features/pages/server/service";
import { db, pool } from "~/platform/db";
import { checkKeys, keys } from "~/platform/encryption";
import { reseal } from "~/platform/reseal";
import { file, page } from "~/platform/schema";

const APP_KEY = process.env.NOTES_ENCRYPTION_KEYS!;
// Fixed, so a broken run leaves no rows in the test database that nobody can open.
const OTHER_KEY = Buffer.alloc(32, 7).toString("base64");
const withKeys = (value: string) =>
  keysFromEnv({ NOTES_ENCRYPTION_KEYS: value }, "NOTES_ENCRYPTION_KEYS");

const workspaceId = randomUUID();
const userId = randomUUID();
const quiet = () => {};
const doc = (text: string): DocNode => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

// Pages and an image as the app stored them before encryption.
async function addPlainRows(pages: number) {
  for (let n = 0; n < pages; n++) {
    const text = `Leivaretsept number ${n}, "juuretis" 100% \\ õäöü 🍞`;
    await db.execute(sql`insert into notes.page (id, workspace_id, title, doc, text, created_by, updated_by, updated_at)
      values (${randomUUID()}, ${workspaceId}, ${`Leib ${n}`}, ${JSON.stringify(doc(text))}::jsonb, ${text}, ${userId}, ${userId},
        now() - make_interval(days => ${n + 1}))`);
  }
  await db.insert(file).values({
    workspaceId,
    mime: "image/png",
    size: 90_000,
    bytes: randomBytes(90_000) as unknown as Stored<Buffer>,
    createdBy: userId,
  });
}

// Everything the database holds of this workspace, as text.
async function dump() {
  const pages = await db.execute<{ row: string }>(
    sql`select page::text as row from notes.page where workspace_id = ${workspaceId} order by id`,
  );
  const files = await db
    .select()
    .from(file)
    .where(eq(file.workspaceId, workspaceId));
  return {
    pages: pages.rows.map((row) => row.row),
    images: files.map((row) =>
      createHash("sha256")
        .update(row.bytes as unknown as Buffer)
        .digest("hex"),
    ),
  };
}

const list = async () =>
  (await listPages(db, workspaceId)).map(({ title, excerpt, updatedAt }) => ({
    title,
    excerpt,
    updatedAt,
  }));

async function clear() {
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
  await db.delete(file).where(eq(file.workspaceId, workspaceId));
}

beforeEach(clear);
afterAll(async () => {
  await clear();
  await pool.end();
});

describe("new pages", () => {
  it("leaves no text in the database, and the app reads and finds it", async () => {
    const made = await createPage(
      db,
      workspaceId,
      userId,
      "Palgaläbirääkimine",
    );
    const saved = await savePage(db, workspaceId, userId, made.id, {
      doc: doc("Küsi 4100 eurot"),
    });
    expect(saved).toMatchObject({
      title: "Palgaläbirääkimine",
      excerpt: "Küsi 4100 eurot",
    });
    const stored = (await dump()).pages.join();
    expect(stored).not.toMatch(/Palga|4100|paragraph/);
    const opened = await getPage(db, workspaceId, made.id);
    expect(opened.page.doc).toEqual(doc("Küsi 4100 eurot"));
    const [found] = await searchPages(db, workspaceId, "küsi 41");
    expect(found).toMatchObject({ id: made.id, snippet: "Küsi 4100 eurot" });
    expect(await searchPages(db, workspaceId, "PALGAL")).toHaveLength(1);
    expect(await searchPages(db, workspaceId, "paragraph")).toEqual([]);
  });

  it("opens a page whose id came in upper case", async () => {
    const id = randomUUID();
    const upper = id.toUpperCase();
    await createPage(db, workspaceId, userId, "Kaubad", null, upper);
    await savePage(db, workspaceId, userId, upper, { doc: doc("Piim") });
    const { page: opened } = await getPage(db, workspaceId, id);
    expect(opened).toMatchObject({ title: "Kaubad", doc: doc("Piim") });
  });
});

describe("the start check", () => {
  it("does not take a title that only begins like a sealed value for one", async () => {
    await addPlainRows(1);
    await db.execute(
      sql`update notes.page set title = 'enc:v1:minu märkmed' where workspace_id = ${workspaceId}`,
    );
    await checkKeys(pool, keys);
    expect(await reseal(pool, withKeys(`plain,${APP_KEY}`), quiet)).toBe(0);
  });

  it("finds the old key on a page that holds only an image", async () => {
    const made = await createPage(db, workspaceId, userId, "");
    await savePage(db, workspaceId, userId, made.id, {
      doc: { type: "doc", content: [{ type: "image", attrs: { src: "/x" } }] },
    });
    await reseal(pool, withKeys(`${OTHER_KEY},${APP_KEY}`), quiet);
    await expect(checkKeys(pool, keys)).rejects.toThrow("misses a key");
  });
});

describe("the scripts", () => {
  it("read old rows, encrypt them after a stop, and undo everything", async () => {
    await addPlainRows(120);
    const before = await dump();
    const shown = await list();
    expect(shown[3]).toMatchObject({ title: "Leib 3" });

    // Stops after the first step, like a closed terminal.
    let steps = 0;
    await expect(
      reseal(pool, keys, (line) => {
        if (line.includes("done")) steps += 1;
        if (steps === 1) throw new Error("stopped");
      }),
    ).rejects.toThrow("stopped");
    const half = (await dump()).pages.filter((row) => row.includes("Leib"));
    expect(half).toHaveLength(70);
    expect(await list()).toEqual(shown);
    expect(
      await searchPages(db, workspaceId, "leivaretsept", 500),
    ).toHaveLength(120);

    expect(await reseal(pool, keys, quiet)).toBe(0);
    const sealed = await dump();
    expect(sealed.pages.join()).not.toMatch(/Leib|Leiva/);
    expect(sealed.images).not.toEqual(before.images);
    expect(await list()).toEqual(shown);

    // A second run finds nothing to do.
    await reseal(pool, keys, quiet);
    expect(await dump()).toEqual(sealed);

    expect(await reseal(pool, withKeys(`plain,${APP_KEY}`), quiet)).toBe(0);
    expect(await dump()).toEqual(before);
  });

  it("rotate the key, and the old key is no longer needed", async () => {
    await addPlainRows(3);
    await reseal(pool, withKeys(OTHER_KEY), quiet);
    await expect(checkKeys(pool, keys)).rejects.toThrow("misses a key");
    await createPage(db, workspaceId, userId, "Uus");

    const both = withKeys(`${APP_KEY},${OTHER_KEY}`);
    await checkKeys(pool, both);
    expect(await reseal(pool, both, quiet)).toBe(0);
    await checkKeys(pool, keys);
    expect((await list()).map((row) => row.title)).toEqual([
      "Uus",
      "Leib 0",
      "Leib 1",
      "Leib 2",
    ]);
    const [image] = await db
      .select()
      .from(file)
      .where(eq(file.workspaceId, workspaceId));
    expect(
      openBytes(keys, "notes.file.bytes", image!.id, image!.bytes),
    ).toHaveLength(90_000);
  });

  it("leave a row that no key opens as it is, and say so", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(quiet);
    await addPlainRows(2);
    await reseal(pool, withKeys(OTHER_KEY), quiet);
    const before = await dump();
    expect(await reseal(pool, keys, quiet)).toBe(3);
    expect(await dump()).toEqual(before);
    expect(errors).toHaveBeenCalledTimes(3);
    errors.mockRestore();
  });
});

describe("a changed value", () => {
  it("does not open, and the other pages still show", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(quiet);
    const good = await createPage(db, workspaceId, userId, "Terve");
    const bad = await createPage(db, workspaceId, userId, "Rikutud");
    await db.execute(
      sql`update notes.page set title = (select title from notes.page where id = ${good.id}) where id = ${bad.id}`,
    );
    await expect(getPage(db, workspaceId, bad.id)).rejects.toThrow(
      "changed or damaged",
    );
    expect((await list()).map((row) => row.title)).toEqual([
      "This page cannot be read",
      "Terve",
    ]);
    expect(await searchPages(db, workspaceId, "terve")).toHaveLength(1);
    errors.mockRestore();
  });
});
