import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { Readable } from "node:stream";
import { inArray, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addToAlbum,
  createAlbum,
  getAlbum,
  setLink,
  setShare,
  sharedAlbumHas,
} from "~/features/albums/server/service";
import { ingest } from "~/features/media/server/ingest";
import { media } from "~/features/media/server/schema";
import {
  getDetail,
  labelStats,
  placed,
  search,
  timeline,
  updateInfo,
} from "~/features/media/server/service";
import { originalPath } from "~/features/media/server/storage";
import {
  checkPassword,
  createPassword,
  deletePrivate,
  hasPassword,
  moveIn,
  moveOut,
  privateItems,
} from "~/features/private/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const mari = { userId: randomUUID() };
const jaan = { userId: randomUUID() };

async function upload(color: string) {
  const bytes = await sharp({
    create: { width: 300, height: 200, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();
  const result = await ingest(db, {
    body: Readable.from(bytes),
    fileName: "IMG.JPG",
    declaredType: "image/jpeg",
    lastModified: null,
    timeZone: "UTC",
    ownerId: mari.userId,
    overrides: { place: "Secret beach", latitude: 59.4, longitude: 24.7 },
  });
  if (result.status !== "added") throw new Error(result.status);
  return result.id;
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Private test')`,
  );
  for (const [actor, name] of [
    [mari, "Mari"],
    [jaan, "Jaan"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${name.toLowerCase()}-${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${actor.userId}, 'member')`,
    );
  }
});

afterAll(async () => {
  // Everything goes through Private, which deletes without the trash and removes the files.
  const ids = (
    await db
      .select({ id: media.id })
      .from(media)
      .where(inArray(media.ownerId, [mari.userId]))
  ).map((row) => row.id);
  await moveIn(db, mari, ids);
  await deletePrivate(db, mari, ids);
  await db.execute(
    sql`delete from photos.private_vault where owner_id in (${mari.userId}, ${jaan.userId})`,
  );
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId})`,
  );
  await pool.end();
});

describe("Private", () => {
  it("needs a password before anything moves in", async () => {
    const id = await upload("#a11");
    await expect(moveIn(db, mari, [id])).rejects.toThrow("Set a password");
    await expect(createPassword(db, mari, "short")).rejects.toThrow(
      "at least 6",
    );
    await createPassword(db, mari, "kitten-42");
    await expect(createPassword(db, mari, "other-password")).rejects.toThrow(
      "already has",
    );
    expect(await hasPassword(db, mari)).toBe(true);
    expect(await checkPassword(db, mari, "kitten-42")).toBe(true);
    expect(await checkPassword(db, mari, "kitten-43")).toBe(false);
    expect(await checkPassword(db, jaan, "kitten-42")).toBe(false);
  });

  it("stops guessing after ten wrong passwords", async () => {
    await createPassword(db, jaan, "puppy-77");
    const attempts = await Promise.allSettled(
      Array.from({ length: 12 }, () => checkPassword(db, jaan, "puppy-78")),
    );
    expect(attempts.filter((a) => a.status === "rejected").length).toBe(3);
    await expect(checkPassword(db, jaan, "puppy-77")).rejects.toThrow(
      "Too many wrong passwords",
    );
    expect(await checkPassword(db, mari, "kitten-42")).toBe(true);
  });

  it("hides a private photo from the timeline, search, map, albums and agents", async () => {
    const id = await upload("#1a1");
    const { id: albumId } = await createAlbum(db, mari, "Beach", [id]);
    await setShare(db, mari, albumId, jaan.userId, "view");
    const { shareToken } = await setLink(db, mari, albumId, true);
    const before = await labelStats(db, mari);

    expect(await moveIn(db, mari, [id])).toBe(1);
    expect((await timeline(db, mari)).map((item) => item.id)).not.toContain(id);
    expect(
      (await search(db, mari, "secret beach")).map((item) => item.id),
    ).not.toContain(id);
    expect((await placed(db, mari)).map((item) => item.id)).not.toContain(id);
    expect((await labelStats(db, mari)).total).toBe(before.total - 1);
    expect((await getAlbum(db, mari, albumId)).items).toEqual([]);
    expect(await sharedAlbumHas(db, shareToken!, id)).toBe(false);
    await expect(getDetail(db, mari, id)).rejects.toThrow("No such photo");
    await expect(getDetail(db, jaan, id)).rejects.toThrow("No such photo");
    await expect(updateInfo(db, mari, id, { labels: ["x"] })).rejects.toThrow(
      "No such photo",
    );
    expect(await addToAlbum(db, mari, albumId, [id])).toBe(0);

    expect((await privateItems(db, mari)).map((item) => item.id)).toContain(id);
    expect((await getDetail(db, mari, id, true)).locked).toBe(true);
    await expect(getDetail(db, jaan, id, true)).rejects.toThrow(
      "No such photo",
    );
  });

  it("moves a photo back to the library, or deletes it without the trash", async () => {
    const back = await upload("#11a");
    const gone = await upload("#aa1");
    await moveIn(db, mari, [back, gone]);
    expect(await moveOut(db, mari, [back])).toBe(1);
    expect((await timeline(db, mari)).map((item) => item.id)).toContain(back);
    expect(await deletePrivate(db, mari, [back])).toBe(0);
    expect(await deletePrivate(db, mari, [gone])).toBe(1);
    expect(existsSync(originalPath(gone))).toBe(false);
  });
});
