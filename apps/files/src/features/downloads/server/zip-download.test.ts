import type { Actor } from "~/features/nodes/server/access";
import type { Member } from "~/features/nodes/server/service";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readZip } from "~/features/downloads/server/read-zip";
import { zipStream } from "~/features/downloads/server/zip";
import { serveZip, zipOf } from "~/features/downloads/server/zip-download";
import { createFolder, trashNodes } from "~/features/nodes/server/service";
import {
  body,
  dropWorkspace,
  makeWorkspace,
} from "~/features/nodes/server/test-people";
import { setLink, setPerson } from "~/features/shares/server/service";
import { addFile } from "~/features/uploads/server/upload";
import { db, pool } from "~/platform/db";

let workspaceId = "";
let ann: Member;
let ben: Member;
let cat: Member;
const ids: Record<string, string> = {};
let token = "";

async function folder(key: string, parentId: string | null, name = key) {
  ids[key] = (await createFolder(db, ann, { parentId, name })).id;
}

async function file(key: string, parentId: string, name: string, text: string) {
  ids[key] = (
    await addFile(db, ann, {
      parentId,
      name,
      declaredType: "text/plain",
      size: Buffer.byteLength(text),
      body: body(text),
    })
  ).id;
}

beforeAll(async () => {
  const team = await makeWorkspace(["Ann", "Ben", "Cat"]);
  workspaceId = team.workspaceId;
  [ann, ben, cat] = team.people as [Member, Member, Member];
  await folder("Trip", null);
  await file("a", ids.Trip!, "a.txt", "aaa");
  await folder("Sub", ids.Trip!);
  await file("b", ids.Sub!, "b.txt", "bbb");
  await folder("Empty", ids.Trip!);
  await file("old", ids.Trip!, "old.txt", "old");
  await folder("Bin", ids.Trip!);
  await file("c", ids.Bin!, "c.txt", "ccc");
  await folder("Dups", ids.Trip!);
  await file("same1", ids.Dups!, "Same.txt", "1");
  await file("same2", ids.Dups!, "same.txt", "2");
  await file("x", ids.Trip!, "x", "x");
  await folder("Private", null);
  await file("secret", ids.Private!, "secret.txt", "secret");
  await trashNodes(db, ann, { ids: [ids.old!, ids.Bin!] });
  await setPerson(db, ann, {
    nodeId: ids.Trip!,
    userId: ben.userId,
    role: "view",
  });
  token = (await setLink(db, ann, { nodeId: ids.Sub!, role: "view" })).token!;
});

afterAll(async () => {
  await dropWorkspace(workspaceId);
  await pool.end();
});

async function paths(actor: Actor, picked: string[]) {
  const zip = await zipOf(db, actor, picked);
  if (!zip) return null;
  const bytes = Buffer.from(
    await new Response(zipStream(zip.entries)).arrayBuffer(),
  );
  return { name: zip.name, entries: readZip(bytes) };
}

describe("zip downloads", () => {
  it("zips a folder with its subfolders, empty folders, and no trash", async () => {
    const zip = await paths(ann, [ids.Trip!]);
    expect(zip?.name).toBe("Trip.zip");
    const all = zip?.entries.map((entry) => entry.path.toLowerCase());
    expect(all).toEqual([
      "trip/",
      "trip/a.txt",
      "trip/dups/",
      "trip/dups/same.txt",
      "trip/dups/same (2).txt",
      "trip/empty/",
      "trip/sub/",
      "trip/sub/b.txt",
      "trip/x",
    ]);
    expect(zip?.entries[7]!.data.toString()).toBe("bbb");
  });

  it("names a selection after its folder and does not repeat nested picks", async () => {
    const zip = await paths(ann, [ids.a!, ids.Sub!, ids.b!]);
    expect(zip?.name).toBe("Trip.zip");
    expect(zip?.entries.map((entry) => entry.path)).toEqual([
      "a.txt",
      "Sub/",
      "Sub/b.txt",
    ]);
  });

  it("leaves out what the person cannot see", async () => {
    const zip = await paths(ben, [ids.Sub!, ids.Private!, ids.secret!]);
    expect(zip?.entries.map((entry) => entry.path)).toEqual([
      "Sub/",
      "Sub/b.txt",
    ]);
    expect(await paths(cat, [ids.Trip!])).toBeNull();
    expect(await paths(ben, [ids.old!, "not-an-id"])).toBeNull();
  });

  it("serves a link visitor only the shared folder, by GET and by POST", async () => {
    const base = "http://files.soroi.localhost:3225/api/zip";
    const response = await serveZip(
      new Request(`${base}?s=${token}&id=${ids.Sub}`),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toContain(
      'filename="Sub.zip"',
    );
    const entries = readZip(Buffer.from(await response.arrayBuffer()));
    expect(entries.map((entry) => entry.path)).toEqual(["Sub/", "Sub/b.txt"]);

    const outside = await serveZip(
      new Request(`${base}?s=${token}&id=${ids.Trip}`),
    );
    expect(outside.status).toBe(404);

    const form = new URLSearchParams([
      ["id", ids.b!],
      ["id", ids.a!],
    ]);
    const posted = await serveZip(
      new Request(`${base}?s=${token}`, { method: "POST", body: form }),
    );
    expect(posted.status).toBe(200);
    expect(
      readZip(Buffer.from(await posted.arrayBuffer())).map(
        (entry) => entry.path,
      ),
    ).toEqual(["b.txt"]);
  });
});
