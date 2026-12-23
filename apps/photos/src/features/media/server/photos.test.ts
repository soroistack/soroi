import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, rm, truncate, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { eq, inArray, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addToAlbum,
  createAlbum,
  getAlbum,
  listAlbums,
  removeFromAlbum,
  setLink,
  setShare,
  sharedAlbum,
  sharedAlbumHas,
} from "~/features/albums/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { ingest } from "~/features/media/server/ingest";
import { media } from "~/features/media/server/schema";
import {
  deleteForever,
  getDetail,
  memories,
  moveToTrash,
  purgeExpiredTrash,
  search,
  timeline,
  trash,
  updateInfo,
} from "~/features/media/server/service";
import { originalPath, thumbPath } from "~/features/media/server/storage";
import { findKnown, findStored } from "~/features/upload/server/known";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const mari = { userId: randomUUID() };
const jaan = { userId: randomUUID() };
// Shares no workspace with Mari or Jaan.
const outsider = { userId: randomUUID() };
const people = [mari, jaan, outsider].map((actor) => actor.userId);

async function picture(
  color: string,
  exif?: Record<string, Record<string, string>>,
) {
  const image = sharp({
    create: { width: 600, height: 400, channels: 3, background: color },
  });
  return (exif ? image.withExif(exif) : image).jpeg().toBuffer();
}

async function upload(
  actor: { userId: string },
  bytes: Buffer,
  fileName = "IMG_1.JPG",
  overrides = {},
) {
  return ingest(db, {
    body: Readable.from(bytes),
    fileName,
    declaredType: "image/jpeg",
    lastModified: new Date("2020-01-02T10:00:00Z"),
    timeZone: "Europe/Tallinn",
    ownerId: actor.userId,
    overrides,
  });
}

function added(result: Awaited<ReturnType<typeof ingest>>) {
  if (result.status !== "added")
    throw new Error(`Expected a new photo, got ${result.status}`);
  return result.id;
}

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Photos test')`,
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
  const rows = await db
    .select({ id: media.id })
    .from(media)
    .where(inArray(media.ownerId, people));
  await db
    .update(media)
    .set({ deletedAt: new Date() })
    .where(inArray(media.ownerId, people));
  await deleteForever(db, mari);
  await deleteForever(db, jaan);
  await deleteForever(db, outsider);
  expect(rows.every((row) => !existsSync(originalPath(row.id)))).toBe(true);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId})`,
  );
  await pool.end();
});

describe("ingest", () => {
  it("reads the EXIF date, place and camera, and makes the copies", async () => {
    const bytes = await picture("#3a6", {
      IFD0: { Make: "Canon", Model: "Canon EOS R6" },
      IFD2: { DateTimeOriginal: "2019:06:15 10:20:30" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "59/1 26/1 1332/100",
        GPSLongitudeRef: "E",
        GPSLongitude: "24/1 45/1 1300/100",
      },
    });
    const id = added(await upload(mari, bytes));
    const detail = await getDetail(db, mari, id);
    expect(detail.takenAt).toBe("2019-06-15 10:20:30");
    expect(detail.camera).toBe("Canon EOS R6");
    expect(detail.latitude).toBeCloseTo(59.437, 3);
    expect(detail.longitude).toBeCloseTo(24.7536, 3);
    expect([detail.width, detail.height]).toEqual([600, 400]);
    expect(existsSync(thumbPath(id))).toBe(true);
  });

  it("falls back to the file's time in the uploader's zone without EXIF", async () => {
    const id = added(await upload(mari, await picture("#36a"), "scan.jpg"));
    expect((await getDetail(db, mari, id)).takenAt).toBe("2020-01-02 12:00:00");
  });

  it("stores a file once per person and brings it back from the trash", async () => {
    const bytes = await picture("#a63");
    const id = added(await upload(mari, bytes));
    await moveToTrash(db, mari, [id]);
    expect(await upload(mari, bytes, "again.jpg")).toMatchObject({
      status: "duplicate",
      id,
    });
    expect((await timeline(db, mari)).some((item) => item.id === id)).toBe(
      true,
    );
    // Another person keeps their own copy.
    expect((await upload(jaan, bytes)).status).toBe("added");
  });

  it("tells a sync app which files the person has, trashed ones too", async () => {
    const bytes = await picture("#3a6");
    const id = added(await upload(mari, bytes));
    const hash = createHash("sha256").update(bytes).digest("hex");
    const other = "0".repeat(64);
    expect(await findKnown(db, mari.userId, [hash, other])).toEqual([hash]);
    await moveToTrash(db, mari, [id]);
    expect(await findKnown(db, mari.userId, [hash])).toEqual([hash]);
    expect(await findKnown(db, outsider.userId, [hash])).toEqual([]);
  });

  it("confirms a file for deletion on the phone only while the original is safe", async () => {
    const bytes = await picture("#2b7");
    const id = added(await upload(mari, bytes));
    const hash = createHash("sha256").update(bytes).digest("hex");
    expect(await findStored(db, mari.userId, [hash])).toEqual([hash]);
    expect(await findStored(db, outsider.userId, [hash])).toEqual([]);
    await truncate(originalPath(id), 10);
    expect(await findStored(db, mari.userId, [hash])).toEqual([]);
    await writeFile(originalPath(id), bytes);
    await moveToTrash(db, mari, [id]);
    expect(await findStored(db, mari.userId, [hash])).toEqual([]);
  });

  it("takes a file again when its stored original is broken or gone", async () => {
    const bytes = await picture("#b72");
    const id = added(await upload(mari, bytes));
    const hash = createHash("sha256").update(bytes).digest("hex");
    for (const breakIt of [
      () => truncate(originalPath(id), 10),
      () => rm(originalPath(id)),
    ]) {
      await breakIt();
      expect(await findKnown(db, mari.userId, [hash])).toEqual([]);
      expect(await upload(mari, bytes)).toMatchObject({
        status: "duplicate",
        id,
      });
      expect(await readFile(originalPath(id))).toEqual(bytes);
      expect(await findStored(db, mari.userId, [hash])).toEqual([hash]);
    }
    // In the trash it stays known, so no app sends it and brings it back.
    await moveToTrash(db, mari, [id]);
    await rm(originalPath(id));
    expect(await findKnown(db, mari.userId, [hash])).toEqual([hash]);
  });

  it("refuses bytes that are not the file the sender hashed", async () => {
    const bytes = await picture("#b27");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const send = (body: Buffer) =>
      ingest(db, {
        body: Readable.from(body),
        fileName: "IMG_2.JPG",
        declaredType: "image/jpeg",
        lastModified: null,
        timeZone: "UTC",
        ownerId: mari.userId,
        expectedSha256: sha256,
      });
    const cut = await send(bytes.subarray(0, bytes.length / 2));
    expect(cut).toEqual({ status: "changed" });
    expect(await findKnown(db, mari.userId, [sha256])).toEqual([]);
    expect(await send(bytes)).toMatchObject({ status: "added", sha256 });
  });

  it("refuses files that are not photos or videos", async () => {
    const result = await ingest(db, {
      body: Readable.from(Buffer.from("hello")),
      fileName: "notes.txt",
      declaredType: "text/plain",
      lastModified: null,
      timeZone: "UTC",
      ownerId: mari.userId,
    });
    expect(result.status).toBe("unsupported");
  });
});

describe("library", () => {
  it("shows each person only their own photos", async () => {
    const id = added(await upload(jaan, await picture("#6a3")));
    expect((await timeline(db, jaan)).map((item) => item.id)).toContain(id);
    expect((await timeline(db, mari)).map((item) => item.id)).not.toContain(id);
    await expect(getDetail(db, mari, id)).rejects.toThrow("No such photo");
    await expect(getDetail(db, outsider, id)).rejects.toThrow("No such photo");
  });

  it("finds photos by label, place, year and month", async () => {
    const id = added(
      await upload(mari, await picture("#29c"), "IMG_9.JPG", {
        takenAt: "2022-07-04 12:00:00",
        place: "Pärnu, Estonia",
      }),
    );
    await updateInfo(db, mari, id, {
      labels: ["Beach", "dog", "dog"],
      description: "Kids on the sand",
    });
    expect((await getDetail(db, mari, id)).labels).toEqual(["beach", "dog"]);
    for (const query of ["beach", "pärnu", "dog 2022", "july sand", "kids"]) {
      expect(
        (await search(db, mari, query)).map((item) => item.id),
        query,
      ).toContain(id);
    }
    expect(
      (await search(db, mari, "beach 2021")).map((item) => item.id),
    ).not.toContain(id);
    expect(await search(db, mari, "   ")).toEqual([]);
  });

  it("lists memories from the same day in earlier years", async () => {
    const id = added(
      await upload(mari, await picture("#c92"), "IMG_10.JPG", {
        takenAt: "2023-03-14 09:00:00",
      }),
    );
    const found = await memories(db, mari, "2026-03-14");
    expect(found.find((memory) => memory.day === "2023-03-14")?.years).toBe(3);
    expect(
      found.flatMap((memory) => memory.items.map((item) => item.id)),
    ).toContain(id);
  });

  it("deletes for good only what is in the trash", async () => {
    const id = added(await upload(mari, await picture("#777")));
    expect(await deleteForever(db, mari, [id])).toBe(0);
    await moveToTrash(db, mari, [id]);
    expect((await trash(db, mari)).map((item) => item.id)).toContain(id);
    expect(await deleteForever(db, mari, [id])).toBe(1);
    expect(existsSync(originalPath(id))).toBe(false);
  });

  it("deletes trashed items for good after 30 days", async () => {
    const old = added(await upload(mari, await picture("#456")));
    const recent = added(await upload(mari, await picture("#654")));
    const kept = added(await upload(mari, await picture("#465")));
    await moveToTrash(db, mari, [old, recent]);
    await db
      .update(media)
      .set({ deletedAt: new Date("2026-11-01T10:00:00Z") })
      .where(eq(media.id, old));
    await db
      .update(media)
      .set({ deletedAt: new Date("2026-11-20T10:00:00Z") })
      .where(eq(media.id, recent));
    await purgeExpiredTrash(db, new Date("2026-12-04T10:00:00Z"));
    const left = await db
      .select({ id: media.id })
      .from(media)
      .where(inArray(media.id, [old, recent, kept]));
    expect(left.map((row) => row.id).sort()).toEqual([recent, kept].sort());
    expect(existsSync(originalPath(old))).toBe(false);
  });
});

describe("albums", () => {
  it("shares an album with one person and lets them add when allowed", async () => {
    const own = added(await upload(mari, await picture("#159")));
    const jaans = added(await upload(jaan, await picture("#951")));
    const { id } = await createAlbum(db, mari, "Trip", [own, jaans]);
    expect((await getAlbum(db, mari, id)).items.map((item) => item.id)).toEqual(
      [own],
    );

    await expect(getAlbum(db, jaan, id)).rejects.toThrow("No such album");
    await setShare(db, mari, id, jaan.userId, "view");
    expect(
      (await listAlbums(db, jaan)).shared.map((album) => album.id),
    ).toContain(id);
    expect((await getDetail(db, jaan, own)).ownerName).toBe("Mari");
    await expect(addToAlbum(db, jaan, id, [jaans])).rejects.toThrow("not add");

    await setShare(db, mari, id, jaan.userId, "add");
    expect(await addToAlbum(db, jaan, id, [jaans])).toBe(1);
    // Jaan removes only what he added.
    await removeFromAlbum(db, jaan, id, [own, jaans]);
    expect((await getAlbum(db, mari, id)).items.map((item) => item.id)).toEqual(
      [own],
    );
    await expect(setLink(db, jaan, id, true)).rejects.toThrow("Only the owner");
    await expect(getAlbum(db, outsider, id)).rejects.toThrow("No such album");
    await expect(getDetail(db, outsider, own)).rejects.toThrow("No such photo");
    await expect(
      setShare(db, mari, id, outsider.userId, "view"),
    ).rejects.toThrow("one of your workspaces");

    await setShare(db, mari, id, jaan.userId, "none");
    await expect(getAlbum(db, jaan, id)).rejects.toThrow("No such album");
    await expect(getDetail(db, jaan, own)).rejects.toThrow("No such photo");
  });

  it("opens a public link without a session until the owner turns it off", async () => {
    const own = added(await upload(mari, await picture("#5af")));
    const other = added(await upload(mari, await picture("#fa5")));
    const { id } = await createAlbum(db, mari, "Public", [own]);
    const { shareToken } = await setLink(db, mari, id, true);
    expect(shareToken).toBeTruthy();
    expect(
      (await sharedAlbum(db, shareToken!)).items.map((item) => item.id),
    ).toEqual([own]);
    expect(await sharedAlbumHas(db, shareToken!, own)).toBe(true);
    expect(await sharedAlbumHas(db, shareToken!, other)).toBe(false);
    await setLink(db, mari, id, false);
    await expect(sharedAlbum(db, shareToken!)).rejects.toThrow(
      "no longer works",
    );
  });
});

describe("MCP over the Soroi relay", () => {
  function rpc(
    method: string,
    params: Record<string, unknown>,
    access: "read" | "write" | null,
  ) {
    const claims = {
      app: "photos",
      userId: mari.userId,
      workspaceId,
      access: access ?? "read",
      connectionId: randomUUID(),
      clientName: "Claude Code",
    } satisfies RelayClaims;
    return handleMcpRequest(
      new Request("http://photos.soroi.localhost/mcp", {
        method: "POST",
        headers: {
          ...(access
            ? {
                Authorization: `Bearer ${signRelayToken(env.AUTH_SECRET, claims)}`,
              }
            : {}),
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": "2025-06-18",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
  }

  async function call(name: string, args: Record<string, unknown>) {
    const response = await rpc(
      "tools/call",
      { name, arguments: args },
      "write",
    );
    return (
      (await response.json()) as {
        result: {
          isError?: boolean;
          content: { type: string; text?: string; data?: string }[];
        };
      }
    ).result;
  }

  it("hides write tools for read access and refuses calls without a token", async () => {
    expect((await rpc("tools/list", {}, null)).status).toBe(401);
    const read = (await (await rpc("tools/list", {}, "read")).json()) as {
      result: { tools: { name: string }[] };
    };
    const names = read.result.tools.map((tool) => tool.name);
    expect(names).toContain("search_photos");
    expect(names).not.toContain("describe_photos");
  });

  it("lets an agent find unlabeled photos, look at one and label it", async () => {
    const id = added(
      await upload(mari, await picture("#e33"), "IMG_77.JPG", {
        takenAt: "2030-01-01 00:00:00",
      }),
    );
    const list = await call("search_photos", { unlabeled: true, limit: 5 });
    expect(list.content[0]?.text).toContain(id);

    const look = await call("get_photo", { id });
    expect(
      look.content.find((part) => part.type === "image")?.data?.length,
    ).toBeGreaterThan(100);

    const saved = await call("describe_photos", {
      photos: [
        { id, labels: ["red", "test card"], description: "A red square" },
      ],
    });
    expect(saved.isError).toBeFalsy();
    expect(
      (await search(db, mari, "test card")).map((item) => item.id),
    ).toContain(id);

    const foreign = await call("describe_photos", {
      photos: [{ id: randomUUID(), labels: ["x"] }],
    });
    expect(foreign.isError).toBe(true);
  });

  it("makes an album with the agent", async () => {
    const id = added(await upload(mari, await picture("#3e3")));
    const made = await call("create_album", {
      title: "Agent album",
      photoIds: [id],
    });
    expect(made.content[0]?.text).toContain("with 1 items");
    const [row] = await db.select().from(media).where(eq(media.id, id));
    expect(row?.ownerId).toBe(mari.userId);
  });
});
