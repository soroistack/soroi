import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  claimInvites,
  invite,
  listAccess,
  openPage,
  removeAccess,
  sharedWithMe,
} from "~/features/access/server/service";
import { file } from "~/features/files/server/schema";
import { uploadFile } from "~/features/files/server/upload";
import { page } from "~/features/pages/server/schema";
import { createPage } from "~/features/pages/server/service";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const tag = workspaceId.slice(0, 8);
const owner = { id: randomUUID(), email: `owner-${tag}@soroi.test` };
const colleague = { id: randomUUID(), email: `colleague-${tag}@soroi.test` };
const friend = { id: randomUUID(), email: `friend-${tag}@soroi.test` };
const unverified = { id: randomUUID(), email: `late-${tag}@soroi.test` };
const stranger = { id: randomUUID(), email: `stranger-${tag}@soroi.test` };
const viewer = (user: { id: string; email: string }, emailVerified = true) => ({
  ...user,
  emailVerified,
});

async function addUser(
  user: { id: string; email: string },
  member: boolean,
  verified = true,
) {
  await db.execute(
    sql`insert into auth.users (id, email, name, email_verified_at) values (${user.id}, ${user.email}, null, ${verified ? sql`now()` : null})`,
  );
  if (member)
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${user.id}, 'member')`,
    );
}

beforeAll(async () => {
  // The dev e-mail sender prints to the console.
  vi.spyOn(console, "info").mockImplementation(() => {});
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Sharing')`,
  );
  await addUser(owner, true);
  await addUser(colleague, true);
  await addUser(friend, false);
  await addUser(unverified, false, false);
  await addUser(stranger, false);
});

afterAll(async () => {
  await db.delete(page).where(eq(page.workspaceId, workspaceId));
  await db.delete(file).where(eq(file.workspaceId, workspaceId));
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
  await db.execute(
    sql`delete from auth.users where id in (${owner.id}, ${colleague.id}, ${friend.id}, ${unverified.id}, ${stranger.id})`,
  );
  await pool.end();
});

const newPage = (title = "Trip") =>
  createPage(db, workspaceId, owner.id, title);

describe("invite", () => {
  it("gives an existing account access at once", async () => {
    const made = await newPage();
    const sent = await invite(db, owner.id, workspaceId, made.id, friend.email);
    expect(sent).toEqual({ result: "added", link: null });
    const opened = await openPage(db, viewer(friend), null, made.id);
    expect(opened.guest).toBe(true);
    expect(await sharedWithMe(db, friend.id)).toEqual([
      expect.objectContaining({ id: made.id, sharedBy: owner.email }),
    ]);
  });

  it("finds the account whatever the case of the e-mail", async () => {
    const made = await newPage();
    const sent = await invite(
      db,
      owner.id,
      workspaceId,
      made.id,
      `  ${friend.email.toUpperCase()} `,
    );
    expect(sent.result).toBe("added");
  });

  it("refuses a member of the workspace and a second invite", async () => {
    const made = await newPage();
    await expect(
      invite(db, owner.id, workspaceId, made.id, colleague.email),
    ).rejects.toThrow("sees every page already");
    await invite(db, owner.id, workspaceId, made.id, friend.email);
    await expect(
      invite(db, owner.id, workspaceId, made.id, friend.email),
    ).rejects.toThrow("has access already");
  });

  it("refuses a page of another workspace", async () => {
    const made = await newPage();
    await expect(
      invite(db, owner.id, randomUUID(), made.id, friend.email),
    ).rejects.toThrow("Page not found");
  });

  it("keeps an invite for an e-mail without an account until sign-in", async () => {
    const made = await newPage();
    const email = `new-${tag}@soroi.test`;
    const sent = await invite(db, owner.id, workspaceId, made.id, email);
    expect(sent.result).toBe("sent");
    expect(await listAccess(db, made.id)).toEqual([
      expect.objectContaining({ email, pending: true, userId: null }),
    ]);

    const newcomer = { id: randomUUID(), email };
    await addUser(newcomer, false);
    try {
      await expect(
        openPage(db, viewer(newcomer), null, made.id),
      ).rejects.toThrow("Page not found");
      await claimInvites(db, viewer(newcomer));
      expect((await openPage(db, viewer(newcomer), null, made.id)).guest).toBe(
        true,
      );
      expect(await listAccess(db, made.id)).toEqual([
        expect.objectContaining({ pending: false, userId: newcomer.id }),
      ]);
    } finally {
      await db.execute(sql`delete from auth.users where id = ${newcomer.id}`);
    }
  });

  it("claims invites to two e-mails of one person as one access", async () => {
    const made = await newPage();
    const extra = `stranger-work-${tag}@soroi.test`;
    const late = `stranger-club-${tag}@soroi.test`;
    await invite(db, owner.id, workspaceId, made.id, extra);
    await invite(db, owner.id, workspaceId, made.id, late);
    await db.execute(
      sql`insert into auth.user_emails (email, user_id) values (${extra}, ${stranger.id}), (${late}, ${stranger.id})`,
    );
    await claimInvites(db, viewer(stranger));
    expect(await listAccess(db, made.id)).toEqual([
      expect.objectContaining({ pending: false, userId: stranger.id }),
    ]);
  });

  it("knows an account by an extra e-mail and never shows its main one", async () => {
    const made = await newPage();
    const [work, club] = [
      `c-work-${tag}@soroi.test`,
      `f-club-${tag}@soroi.test`,
    ];
    await db.execute(
      sql`insert into auth.user_emails (email, user_id) values (${work}, ${colleague.id}), (${club}, ${friend.id})`,
    );
    await expect(
      invite(db, owner.id, workspaceId, made.id, work),
    ).rejects.toThrow("is in this workspace");
    const sent = await invite(db, owner.id, workspaceId, made.id, club);
    expect(sent.result).toBe("added");

    const late = `f-late-${tag}@soroi.test`;
    const other = await newPage();
    await invite(db, owner.id, workspaceId, other.id, late);
    await db.execute(
      sql`insert into auth.user_emails (email, user_id) values (${late}, ${friend.id})`,
    );
    await claimInvites(db, viewer(friend));
    for (const [pageId, email] of [
      [made.id, club],
      [other.id, late],
    ] as const)
      expect(await listAccess(db, pageId)).toEqual([
        expect.objectContaining({ userId: friend.id, email, pending: false }),
      ]);
  });

  it("sends an unverified account an invite and claims it only once verified", async () => {
    const made = await newPage();
    const sent = await invite(
      db,
      owner.id,
      workspaceId,
      made.id,
      unverified.email,
    );
    expect(sent.result).toBe("sent");
    await claimInvites(db, viewer(unverified, false));
    await expect(
      openPage(db, viewer(unverified), null, made.id),
    ).rejects.toThrow("Page not found");
    await claimInvites(db, viewer(unverified));
    expect((await openPage(db, viewer(unverified), null, made.id)).guest).toBe(
      true,
    );
  });
});

describe("openPage", () => {
  it("opens the page for members and hides it from strangers", async () => {
    const made = await newPage();
    const opened = await openPage(db, viewer(colleague), workspaceId, made.id);
    expect(opened.guest).toBe(false);
    await expect(
      openPage(db, viewer(stranger), randomUUID(), made.id),
    ).rejects.toThrow("Page not found");
  });
});

describe("removeAccess", () => {
  it("lets a member remove anyone and a guest only leave", async () => {
    const made = await newPage();
    await invite(db, owner.id, workspaceId, made.id, friend.email);
    await invite(db, owner.id, workspaceId, made.id, stranger.email);
    const [friendRow, strangerRow] = await listAccess(db, made.id);

    await expect(
      removeAccess(db, viewer(friend), null, strangerRow!.id),
    ).rejects.toThrow("Access not found");
    await removeAccess(db, viewer(friend), null, friendRow!.id);
    await removeAccess(db, viewer(colleague), workspaceId, strangerRow!.id);
    expect(await listAccess(db, made.id)).toEqual([]);
    await expect(openPage(db, viewer(friend), null, made.id)).rejects.toThrow(
      "Page not found",
    );
  });
});

it("a guest who sends an image the workspace already has gets an own copy", async () => {
  const made = await newPage();
  await invite(db, owner.id, workspaceId, made.id, friend.email);
  const send = async (user: { id: string }, member: boolean) => {
    vi.spyOn(auth, "user").mockResolvedValue(user as never);
    vi.spyOn(auth.workspaces, "current").mockResolvedValue(
      (member ? { workspace: { id: workspaceId } } : null) as never,
    );
    const body = new FormData();
    body.set("pageId", made.id);
    body.set("file", new File([made.id], "a.png", { type: "image/png" }));
    const answer = await uploadFile(
      new Request("http://notes.test/api/files", { method: "POST", body }),
    );
    return ((await answer.json()) as { url: string }).url;
  };
  const first = await send(owner, true);
  expect(await send(colleague, true)).toBe(first);
  // The first copy is not in a page the guest sees, so its URL would stay closed to them.
  const own = await send(friend, false);
  expect(own).not.toBe(first);
  expect(await send(friend, false)).toBe(own);
});
