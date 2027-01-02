import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Member } from "~/features/nodes/server/service";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { node } from "~/features/nodes/server/schema";
import {
  createFolder,
  deleteForever,
  ensurePath,
  getNode,
  listMyFiles,
  listSharedWithMe,
  listTrash,
  moveNodes,
  openFolder,
  purgeOldTrash,
  restoreNodes,
  searchNodes,
  trashNodes,
} from "~/features/nodes/server/service";
import {
  body,
  dropWorkspace,
  makeWorkspace,
} from "~/features/nodes/server/test-people";
import { openLink, setLink, setPerson } from "~/features/shares/server/service";
import { addFile, usage } from "~/features/uploads/server/upload";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

let workspaceId = "";
let otherWorkspaceId = "";
let ann: Member;
let ben: Member;
let stranger: Member;

beforeAll(async () => {
  const team = await makeWorkspace(["Ann", "Ben"]);
  workspaceId = team.workspaceId;
  [ann, ben] = team.people as [Member, Member];
  const other = await makeWorkspace(["Cid"]);
  otherWorkspaceId = other.workspaceId;
  stranger = other.people[0]!;
});

afterAll(async () => {
  await dropWorkspace(workspaceId);
  await dropWorkspace(otherWorkspaceId);
  await pool.end();
});

async function upload(
  actor: Member | { kind: "link"; token: string },
  parentId: string | null,
  name: string,
  text: string,
) {
  return addFile(db, actor, {
    parentId,
    name,
    declaredType: "",
    size: Buffer.byteLength(text),
    body: body(text),
  });
}

async function blobPath(id: string) {
  const [row] = await db
    .select({ blobKey: node.blobKey })
    .from(node)
    .where(eq(node.id, id));
  return join(resolve(env.FILES_DIR), row!.blobKey!);
}

describe("files are private until shared", () => {
  it("keeps a new file to its owner, and shares a folder with a member", async () => {
    const folder = await createFolder(db, ann, {
      parentId: null,
      name: "Clients",
    });
    const file = await upload(ann, folder.id, "offer.txt", "Price: 80");
    expect((await listMyFiles(db, ann)).map((row) => row.name)).toContain(
      "Clients",
    );
    expect(await listMyFiles(db, ben)).toEqual([]);
    await expect(getNode(db, ben, file.id)).rejects.toThrow(
      /not shared with you/,
    );
    await expect(getNode(db, stranger, file.id)).rejects.toThrow();

    await setPerson(db, ann, {
      nodeId: folder.id,
      userId: ben.userId,
      role: "view",
    });
    // Only the owner sees that a file is shared.
    const sharedFor = async (actor: Member) =>
      (await getNode(db, actor, folder.id)).item.shared;
    expect(await sharedFor(ann)).toBe(true);
    expect(await sharedFor(ben)).toBe(false);
    const mine = await listMyFiles(db, ann);
    expect(mine.find((row) => row.id === folder.id)?.shared).toBe(true);

    const shared = await listSharedWithMe(db, ben);
    expect(shared.map((row) => [row.name, row.role, row.ownerName])).toEqual([
      ["Clients", "view", "Ann"],
    ]);
    const opened = await openFolder(db, ben, folder.id);
    expect(opened.role).toBe("view");
    expect(opened.items.map((row) => row.name)).toEqual(["offer.txt"]);
    // Shares only reach people in the workspace.
    await expect(
      setPerson(db, ann, {
        nodeId: folder.id,
        userId: stranger.userId,
        role: "view",
      }),
    ).rejects.toThrow(/in this workspace/);
  });

  it("lets an editor add files that the folder's owner keeps, but not delete the shared folder", async () => {
    const folder = await createFolder(db, ann, {
      parentId: null,
      name: "Team",
    });
    await expect(upload(ben, folder.id, "a.txt", "a")).rejects.toThrow();
    await setPerson(db, ann, {
      nodeId: folder.id,
      userId: ben.userId,
      role: "edit",
    });
    const added = await upload(ben, folder.id, "a.txt", "a");
    const [row] = await db.select().from(node).where(eq(node.id, added.id));
    expect(row!.ownerId).toBe(ann.userId);
    expect(row!.createdBy).toBe(ben.userId);

    await expect(trashNodes(db, ben, { ids: [folder.id] })).rejects.toThrow(
      /Only the owner/,
    );
    await trashNodes(db, ben, { ids: [added.id] });
    // The file goes to the owner's trash, not the editor's.
    expect((await listTrash(db, ann)).map((item) => item.id)).toContain(
      added.id,
    );
    expect(await listTrash(db, ben)).toEqual([]);
    await setPerson(db, ann, {
      nodeId: folder.id,
      userId: ben.userId,
      role: null,
    });
    await expect(openFolder(db, ben, folder.id)).rejects.toThrow();
  });

  it("finds own and shared files by name", async () => {
    const found = await searchNodes(db, ben, "offer");
    expect(found.map((row) => [row.name, row.path])).toEqual([
      ["offer.txt", "Clients"],
    ]);
    expect(await searchNodes(db, stranger, "offer")).toEqual([]);
  });
});

describe("share links", () => {
  it("opens a folder for anyone with the link, and lets an edit link add files", async () => {
    const folder = await createFolder(db, ann, {
      parentId: null,
      name: "Drop box",
    });
    const inner = await createFolder(db, ann, {
      parentId: folder.id,
      name: "Inner",
    });
    const outside = await upload(ann, null, "private.txt", "secret");
    const { token } = await setLink(db, ann, {
      nodeId: folder.id,
      role: "view",
    });
    const link = { kind: "link" as const, token: token! };

    const opened = await openLink(db, { token: token! });
    expect(opened.kind).toBe("folder");
    expect(
      (await openLink(db, { token: token!, folderId: inner.id })).kind,
    ).toBe("folder");
    await expect(getNode(db, link, outside.id)).rejects.toThrow();
    await expect(upload(link, folder.id, "x.txt", "x")).rejects.toThrow(
      /only view/,
    );

    await setLink(db, ann, { nodeId: folder.id, role: "edit" });
    const added = await upload(link, inner.id, "from-client.txt", "hello");
    const [row] = await db.select().from(node).where(eq(node.id, added.id));
    expect(row!.ownerId).toBe(ann.userId);
    // A link visitor cannot drop a file at the top of anyone's files.
    await expect(upload(link, null, "top.txt", "x")).rejects.toThrow(
      /Pick a folder/,
    );
    expect((await getNode(db, link, added.id)).item.ownerName).toBe("");

    await setLink(db, ann, { nodeId: folder.id, role: null });
    await expect(openLink(db, { token: token! })).rejects.toThrow(/turned off/);
    const again = await setLink(db, ann, { nodeId: folder.id, role: "view" });
    expect(again.token).not.toBe(token);
  });

  it("refuses link changes by someone other than the owner", async () => {
    const file = await upload(ann, null, "mine.txt", "x");
    await expect(
      setLink(db, ben, { nodeId: file.id, role: "view" }),
    ).rejects.toThrow();
  });
});

describe("folders, moves and the trash", () => {
  it("makes folder paths once and refuses to move a folder into itself", async () => {
    const first = await ensurePath(db, ann, {
      parentId: null,
      path: ["Photos", "2027"],
    });
    const second = await ensurePath(db, ann, {
      parentId: null,
      path: ["Photos", "2027"],
    });
    expect(second.folderId).toBe(first.folderId);
    const [photos] = (await listMyFiles(db, ann)).filter(
      (row) => row.name === "Photos",
    );
    await expect(
      moveNodes(db, ann, { ids: [photos!.id], parentId: first.folderId }),
    ).rejects.toThrow(/into itself/);
  });

  it("hides a trashed folder's files, restores them, and deletes the stored file for good", async () => {
    const folder = await createFolder(db, ann, { parentId: null, name: "Old" });
    const file = await upload(ann, folder.id, "old.txt", "bye");
    const path = await blobPath(file.id);
    expect(existsSync(path)).toBe(true);

    await trashNodes(db, ann, { ids: [folder.id] });
    await expect(getNode(db, ann, file.id)).rejects.toThrow();
    await restoreNodes(db, ann, { ids: [folder.id] });
    expect((await getNode(db, ann, file.id)).item.name).toBe("old.txt");

    await trashNodes(db, ann, { ids: [folder.id] });
    // Only trashed nodes can be deleted for good.
    await deleteForever(db, ann, { ids: [file.id] });
    expect(existsSync(path)).toBe(true);
    await deleteForever(db, ann, { ids: [folder.id] });
    expect(existsSync(path)).toBe(false);
    expect(await db.select().from(node).where(eq(node.id, file.id))).toEqual(
      [],
    );
  });

  it("purges what has been in the trash for 30 days", async () => {
    const file = await upload(ann, null, "stale.txt", "x");
    await trashNodes(db, ann, { ids: [file.id] });
    await purgeOldTrash(db, new Date(Date.now() + 29 * 24 * 3600 * 1000));
    expect((await listTrash(db, ann)).map((row) => row.id)).toContain(file.id);
    await purgeOldTrash(db, new Date(Date.now() + 31 * 24 * 3600 * 1000));
    expect((await listTrash(db, ann)).map((row) => row.id)).not.toContain(
      file.id,
    );
  });
});

describe("limits", () => {
  it("refuses a file over the size limit and an upload over the workspace quota", async () => {
    await expect(
      addFile(db, ann, {
        parentId: null,
        name: "big.bin",
        declaredType: "",
        size: 2 * 1024 * 1024,
        body: body(""),
      }),
    ).rejects.toThrow(/up to 1.0 MB/);
    const big = "x".repeat(900 * 1024);
    await upload(ann, null, "one.bin", big);
    await upload(ben, null, "two.bin", big);
    await expect(upload(ann, null, "three.bin", big)).rejects.toThrow(
      /no room/,
    );
    expect((await usage(db, workspaceId)).usedBytes).toBeGreaterThan(
      1.75 * 1024 * 1024,
    );
    const other = await makeWorkspace(["cat"]);
    await expect(
      upload(other.people[0]!, null, "four.bin", big),
    ).rejects.toThrow(/no room for new files/);
    await dropWorkspace(other.workspaceId);
  });

  it("keeps nothing when the body is shorter than its length", async () => {
    await expect(
      addFile(db, ann, {
        parentId: null,
        name: "cut.txt",
        declaredType: "",
        size: 10,
        body: body("short"),
      }),
    ).rejects.toThrow();
    expect((await searchNodes(db, ann, "cut.txt")).length).toBe(0);
  });
});
