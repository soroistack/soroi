import { randomUUID } from "node:crypto";
import type { AttachListing } from "@soroi/suite";
import type { Member } from "~/features/nodes/server/service";
import { signInAs } from "@soroi/auth/testing";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listForAttach, openForAttach } from "~/features/attach/server/attach";
import { createFolder, trashNodes } from "~/features/nodes/server/service";
import { body, dropWorkspace } from "~/features/nodes/server/test-people";
import { setPerson } from "~/features/shares/server/service";
import { addFile } from "~/features/uploads/server/upload";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

const team = randomUUID();
const other = randomUUID();
let ann: Awaited<ReturnType<typeof person>>;
let bob: Awaited<ReturnType<typeof person>>;

async function person(workspaces: string[]) {
  const session = await signInAs(auth, `${randomUUID()}@soroi.test`);
  for (const id of workspaces)
    await db.execute(sql`
      insert into auth.members (workspace_id, user_id, role) values (${id}, ${session.user.id}, 'member')`);
  const member: Member = {
    kind: "member",
    userId: session.user.id,
    workspaceId: team,
  };
  return { session, member };
}

beforeAll(async () => {
  await auth.migrate();
  for (const id of [team, other])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'Test')`,
    );
  ann = await person([team, other]);
  bob = await person([team]);
});

afterAll(async () => {
  await dropWorkspace(other);
  await dropWorkspace(team);
  await pool.end();
});

function upload(owner: Member, name: string, parentId: string | null = null) {
  return addFile(db, owner, {
    parentId,
    name,
    declaredType: "text/html",
    size: 5,
    body: body("hello"),
  });
}

const open = (who: typeof ann, id: string, workspace = team) =>
  openForAttach(
    who.session.request(`/api/attach/${id}?workspace=${workspace}`),
    id,
  );

async function list(who: typeof ann, query: string) {
  const response = await listForAttach(
    who.session.request(`/api/attach?${query}`),
  );
  return {
    status: response.status,
    names: ((await response.json()) as AttachListing).groups?.flatMap((group) =>
      group.items.map((row) => row.name),
    ),
  };
}

describe("files for other apps", () => {
  it("opens a file only for people who may read it, in its own workspace", async () => {
    const folder = await createFolder(db, ann.member, {
      parentId: null,
      name: "Contracts",
    });
    const file = await upload(ann.member, "lõpparve.html", folder.id);
    expect((await open(bob, file.id)).status).toBe(404);
    expect((await open(ann, file.id, other)).status).toBe(404);
    expect((await open(bob, file.id, other)).status).toBe(403);
    expect(
      (await openForAttach(new Request("http://x/?workspace="), file.id))
        .status,
    ).toBe(401);

    await setPerson(db, ann.member, {
      nodeId: folder.id,
      userId: bob.member.userId,
      role: "view",
    });
    const copy = await open(bob, file.id);
    expect(copy.status).toBe(200);
    expect(copy.headers.get("content-type")).toBe("application/octet-stream");
    expect(copy.headers.get("x-file-type")).toBe("text/html");
    expect(decodeURIComponent(copy.headers.get("x-file-name")!)).toBe(
      "lõpparve.html",
    );
    expect(await copy.text()).toBe("hello");
    expect((await open(bob, folder.id)).status).toBe(404);

    await trashNodes(db, ann.member, { ids: [file.id] });
    expect((await open(bob, file.id)).status).toBe(404);
  });

  it("lists own and shared files of the asked workspace, and nobody else's", async () => {
    await upload(ann.member, "hidden-plan.html");
    await upload(bob.member, "visible-plan.html");
    const top = await list(bob, `workspace=${team}`);
    expect(top.names).toContain("visible-plan.html");
    expect(top.names).toContain("Contracts");
    expect(top.names).not.toContain("hidden-plan.html");
    expect((await list(bob, `workspace=${team}&q=plan`)).names).toEqual([
      "visible-plan.html",
    ]);
    expect((await list(ann, `workspace=${other}&q=plan`)).names).toEqual([]);
    expect((await list(bob, `workspace=${other}`)).status).toBe(403);
  });
});
