import { createHash, randomBytes } from "node:crypto";
import type { Member } from "~/features/nodes/server/service";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleDav, segmentsOf, tokenOf } from "~/features/dav/server/dav";
import { uniqueNames } from "~/features/dav/server/tree";
import { createFolder, listTrash } from "~/features/nodes/server/service";
import {
  dropWorkspace,
  makeWorkspace,
} from "~/features/nodes/server/test-people";
import { setPerson } from "~/features/shares/server/service";
import { db, pool } from "~/platform/db";

let workspaceId = "";
let ann: Member;
let ben: Member;
const tokens = new Map<string, string>();

async function tokenFor(person: Member) {
  const token = `fi_${randomBytes(24).toString("base64url")}`;
  const hash = createHash("sha256").update(token).digest("hex");
  await db.execute(sql`
    insert into auth.api_tokens (id, user_id, workspace_id, name, prefix, scopes)
    values (${hash}, ${person.userId}, ${person.workspaceId}, 'Test', ${token.slice(0, 10)}, 'files')`);
  tokens.set(person.userId, token);
}

beforeAll(async () => {
  const team = await makeWorkspace(["Ann", "Ben"]);
  workspaceId = team.workspaceId;
  [ann, ben] = team.people as [Member, Member];
  await tokenFor(ann);
  await tokenFor(ben);
});

afterAll(async () => {
  await db.execute(sql`
    delete from auth.api_tokens where user_id in (${ann.userId}, ${ben.userId})`);
  await dropWorkspace(workspaceId);
  await pool.end();
});

const base = "http://files.soroi.localhost:3225";

function dav(
  person: Member | null,
  method: string,
  path: string,
  init: { headers?: Record<string, string>; body?: string } = {},
) {
  const headers: Record<string, string> = { ...init.headers };
  if (person) {
    const pair = `anyone:${tokens.get(person.userId)}`;
    headers.authorization = `Basic ${Buffer.from(pair).toString("base64")}`;
  }
  if (init.body !== undefined)
    headers["content-length"] = String(Buffer.byteLength(init.body));
  return handleDav(
    new Request(`${base}${path}`, { method, headers, body: init.body }),
  );
}

function hrefs(xml: string) {
  return [...xml.matchAll(/<d:href>([^<]*)<\/d:href>/g)].map((m) => m[1]);
}

describe("WebDAV", () => {
  it("needs a Files token and never takes the session cookie", async () => {
    const none = await dav(null, "PROPFIND", "/dav/");
    expect(none.status).toBe(401);
    expect(none.headers.get("www-authenticate")).toContain("Basic");
    const cookie = await dav(null, "PROPFIND", "/dav/", {
      headers: { cookie: "soroi=anything" },
    });
    expect(cookie.status).toBe(401);
    const wrong = await handleDav(
      new Request(`${base}/dav/`, {
        method: "PROPFIND",
        headers: { authorization: "Bearer fi_not-a-token" },
      }),
    );
    expect(wrong.status).toBe(401);
  });

  it("lists the two top folders with the workspace quota", async () => {
    const root = await dav(ann, "PROPFIND", "/dav/", {
      headers: { depth: "1" },
    });
    expect(root.status).toBe(207);
    const xml = await root.text();
    expect(hrefs(xml)).toEqual([
      "/dav/",
      "/dav/My%20files/",
      "/dav/Shared%20with%20me/",
    ]);
    expect(xml).toContain("<d:quota-available-bytes>");
  });

  it("uploads, lists, reads ranges, replaces and renames files", async () => {
    expect((await dav(ann, "MKCOL", "/dav/My%20files/Plans")).status).toBe(201);
    expect((await dav(ann, "MKCOL", "/dav/My%20files/Plans")).status).toBe(405);
    expect(
      (await dav(ann, "MKCOL", "/dav/My%20files/Nope/Deeper")).status,
    ).toBe(409);
    const put = await dav(ann, "PUT", "/dav/My%20files/Plans/a%20b.txt", {
      body: "0123456789",
    });
    expect(put.status).toBe(201);

    const list = await dav(ann, "PROPFIND", "/dav/My%20files/Plans/", {
      headers: { depth: "1" },
    });
    const xml = await list.text();
    expect(hrefs(xml)).toEqual([
      "/dav/My%20files/Plans/",
      "/dav/My%20files/Plans/a%20b.txt",
    ]);
    expect(xml).toContain("<d:getcontentlength>10</d:getcontentlength>");

    const part = await dav(ann, "GET", "/dav/My%20files/Plans/a%20b.txt", {
      headers: { range: "bytes=2-4" },
    });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe("234");
    expect(part.headers.get("content-disposition")).toMatch(/^attachment;/);

    const again = await dav(ann, "PUT", "/dav/My%20files/Plans/a%20b.txt", {
      body: "new",
    });
    expect(again.status).toBe(204);
    const read = await dav(ann, "GET", "/dav/My%20files/Plans/a%20b.txt");
    expect(await read.text()).toBe("new");

    const moved = await dav(ann, "MOVE", "/dav/My%20files/Plans/a%20b.txt", {
      headers: { destination: `${base}/dav/My%20files/c.txt` },
    });
    expect(moved.status).toBe(201);
    expect((await dav(ann, "GET", "/dav/My%20files/c.txt")).status).toBe(200);
    expect(
      (await dav(ann, "GET", "/dav/My%20files/Plans/a%20b.txt")).status,
    ).toBe(404);
  });

  it("moves over an existing file only with Overwrite, and the old one goes to the trash", async () => {
    await dav(ann, "PUT", "/dav/My%20files/x.txt", { body: "x" });
    await dav(ann, "PUT", "/dav/My%20files/y.txt", { body: "y" });
    const refused = await dav(ann, "MOVE", "/dav/My%20files/x.txt", {
      headers: {
        destination: "/dav/My%20files/y.txt",
        overwrite: "F",
      },
    });
    expect(refused.status).toBe(412);
    const replaced = await dav(ann, "MOVE", "/dav/My%20files/x.txt", {
      headers: { destination: "/dav/My%20files/y.txt" },
    });
    expect(replaced.status).toBe(204);
    const read = await dav(ann, "GET", "/dav/My%20files/y.txt");
    expect(await read.text()).toBe("x");
    const trash = await listTrash(db, ann);
    expect(trash.map((row) => row.name)).toContain("y.txt");
  });

  it("puts deleted items in the Files trash", async () => {
    await dav(ann, "MKCOL", "/dav/My%20files/Old");
    await dav(ann, "PUT", "/dav/My%20files/Old/inside.txt", { body: "i" });
    expect((await dav(ann, "DELETE", "/dav/My%20files/Old")).status).toBe(204);
    expect((await dav(ann, "PROPFIND", "/dav/My%20files/Old")).status).toBe(
      404,
    );
    const trash = await listTrash(db, ann);
    expect(trash.map((row) => row.name)).toContain("Old");
    expect((await dav(ann, "DELETE", "/dav/My%20files")).status).toBe(403);
  });

  it("shows what others share, and keeps view-only shares read-only", async () => {
    const folder = await createFolder(db, ben, {
      parentId: null,
      name: "Team",
    });
    await setPerson(db, ben, {
      nodeId: folder.id,
      userId: ann.userId,
      role: "view",
    });
    await dav(ben, "PUT", "/dav/My%20files/Team/notes.txt", { body: "hi" });

    const list = await dav(ann, "PROPFIND", "/dav/Shared%20with%20me/", {
      headers: { depth: "1" },
    });
    expect(hrefs(await list.text())).toContain("/dav/Shared%20with%20me/Team/");
    const read = await dav(
      ann,
      "GET",
      "/dav/Shared%20with%20me/Team/notes.txt",
    );
    expect(await read.text()).toBe("hi");
    const write = await dav(
      ann,
      "PUT",
      "/dav/Shared%20with%20me/Team/mine.txt",
      { body: "no" },
    );
    expect(write.status).toBe(403);
    const top = await dav(ann, "PUT", "/dav/Shared%20with%20me/loose.txt", {
      body: "no",
    });
    expect(top.status).toBe(403);
    // Ben's own files stay out of Ann's tree.
    expect(
      (await dav(ann, "GET", "/dav/My%20files/Team/notes.txt")).status,
    ).toBe(404);
  });

  it("answers 507 when the workspace is full", async () => {
    // The test quota is 0.002 GB, about 2 MB, and the largest file is 1 MB.
    const big = "x".repeat(900_000);
    await dav(ann, "PUT", "/dav/My%20files/big1.bin", { body: big });
    await dav(ann, "PUT", "/dav/My%20files/big2.bin", { body: big });
    const full = await dav(ann, "PUT", "/dav/My%20files/big3.bin", {
      body: big,
    });
    expect(full.status).toBe(507);
  });
});

describe("WebDAV names", () => {
  it("numbers siblings with the same name, oldest first", () => {
    const rows = uniqueNames([
      { name: "a.txt" },
      { name: "a.txt" },
      { name: "a (2).txt" },
      { name: "notes" },
      { name: "notes" },
    ]);
    expect(rows.map((row) => row.davName)).toEqual([
      "a.txt",
      "a (3).txt",
      "a (2).txt",
      "notes",
      "notes (2)",
    ]);
  });

  it("reads paths and tokens", () => {
    expect(segmentsOf("/dav/My%20files/a%2Fb")).toEqual(["My files", "a/b"]);
    expect(segmentsOf("/dav")).toEqual([]);
    expect(segmentsOf("/davx")).toBeNull();
    expect(segmentsOf("/dav/%E0%A4%A")).toBeNull();
    const basic = Buffer.from("me:fi_abc").toString("base64");
    expect(tokenOf(`Basic ${basic}`)).toBe("fi_abc");
    expect(tokenOf("Bearer fi_xyz")).toBe("fi_xyz");
    expect(tokenOf(null)).toBeNull();
  });
});
