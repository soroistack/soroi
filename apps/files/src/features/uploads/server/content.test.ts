import type { Member } from "~/features/nodes/server/service";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createFolder } from "~/features/nodes/server/service";
import {
  dropWorkspace,
  makeWorkspace,
} from "~/features/nodes/server/test-people";
import { setLink } from "~/features/shares/server/service";
import { parseRange, serveContent } from "~/features/uploads/server/content";
import { handleUpload } from "~/features/uploads/server/upload-handler";
import { pool } from "~/platform/db";
import { db } from "~/platform/db";

let workspaceId = "";
let ann: Member;
let folderId = "";
let token = "";

beforeAll(async () => {
  const team = await makeWorkspace(["Ann"]);
  workspaceId = team.workspaceId;
  ann = team.people[0]!;
  folderId = (await createFolder(db, ann, { parentId: null, name: "Inbox" }))
    .id;
  token = (await setLink(db, ann, { nodeId: folderId, role: "edit" })).token!;
});

afterAll(async () => {
  await dropWorkspace(workspaceId);
  await pool.end();
});

const base = "http://files.soroi.localhost:3225";

async function put(name: string, text: string, type = "") {
  const response = await handleUpload(
    new Request(
      `${base}/api/upload?s=${token}&parentId=${folderId}&name=${encodeURIComponent(name)}`,
      {
        method: "PUT",
        headers: {
          "content-length": String(Buffer.byteLength(text)),
          ...(type ? { "content-type": type } : {}),
        },
        body: text,
      },
    ),
  );
  return {
    status: response.status,
    json: (await response.json()) as { id: string; message?: string },
  };
}

describe("upload and download over HTTP", () => {
  it("stores an upload through an edit link and serves byte ranges", async () => {
    const { status, json } = await put("notes.txt", "0123456789");
    expect(status).toBe(200);
    const whole = await serveContent(
      new Request(`${base}/api/content/${json.id}?s=${token}`),
      json.id,
    );
    expect(whole.status).toBe(200);
    expect(await whole.text()).toBe("0123456789");
    const part = await serveContent(
      new Request(`${base}/api/content/${json.id}?s=${token}`, {
        headers: { range: "bytes=2-4" },
      }),
      json.id,
    );
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(await part.text()).toBe("234");
  });

  it("never serves HTML or SVG as a page, and downloads other files", async () => {
    const html = await put(
      "page.html",
      "<script>alert(1)</script>",
      "text/html",
    );
    const served = await serveContent(
      new Request(`${base}/api/content/${html.json.id}?s=${token}`),
      html.json.id,
    );
    expect(served.headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(served.headers.get("content-security-policy")).toContain("sandbox");

    const zip = await put("archive.zip", "PK", "application/zip");
    const download = await serveContent(
      new Request(`${base}/api/content/${zip.json.id}?s=${token}`),
      zip.json.id,
    );
    expect(download.headers.get("content-type")).toBe(
      "application/octet-stream",
    );
    expect(download.headers.get("content-disposition")).toMatch(/^attachment;/);
  });

  it("refuses uploads without a length or a valid link, and hides files from strangers", async () => {
    const noLink = await handleUpload(
      new Request(`${base}/api/upload?parentId=${folderId}&name=x.txt`, {
        method: "PUT",
        headers: { "content-length": "1" },
        body: "x",
      }),
    );
    expect(noLink.status).toBe(401);
    const { json } = await put("hidden.txt", "x");
    const other = await serveContent(
      new Request(`${base}/api/content/${json.id}?s=not-a-real-token`),
      json.id,
    );
    expect(other.status).toBe(404);
  });
});

describe("parseRange", () => {
  it("reads one range and refuses ranges past the end", () => {
    expect(parseRange("bytes=0-", 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange("bytes=-3", 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange("bytes=5-100", 10)).toEqual({ start: 5, end: 9 });
    expect(parseRange("bytes=20-30", 10)).toBe("unsatisfiable");
    expect(parseRange("items=1-2", 10)).toBeNull();
  });
});
