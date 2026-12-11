import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createChannel,
  ensureDefaultChannel,
  getChannel,
  leaveChannel,
  markRead,
  openDirect,
  sidebar,
} from "~/features/channels/server/service";
import {
  activity,
  deleteMessage,
  editMessage,
  getThread,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";
import { pull } from "~/features/sync/server/pull";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const person = (
  name: string,
  isAdmin = false,
  ws = workspaceId,
): Actor & { name: string } => ({
  userId: randomUUID(),
  workspaceId: ws,
  isAdmin,
  name,
});
const mari = person("Mari Tamm", true);
const jaan = person("Jaan Kask");
const liis = person("Liis Lepp");
const stranger = person("Other Person", true, otherWorkspace);

beforeAll(async () => {
  for (const [id, name] of [
    [workspaceId, "Chat test"],
    [otherWorkspace, "Other"],
  ])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, ${name})`,
    );
  for (const who of [mari, jaan, liis, stranger]) {
    const email = `${who.name.split(" ")[0]!.toLowerCase()}-${who.userId.slice(0, 8)}@soroi.test`;
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${who.userId}, ${email}, ${who.name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${who.workspaceId}, ${who.userId}, ${who.isAdmin ? "owner" : "member"})`,
    );
  }
});

afterAll(async () => {
  await db.execute(
    sql`delete from chat.channel where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.members where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId}, ${liis.userId}, ${stranger.userId})`,
  );
  await pool.end();
});

describe("channels", () => {
  it("makes one #general that everyone is in and nobody can leave", async () => {
    const [a, b] = await Promise.all([
      ensureDefaultChannel(db, mari),
      ensureDefaultChannel(db, jaan),
    ]);
    expect(a.id).toBe(b.id);
    expect(a.name).toBe("general");
    await expect(leaveChannel(db, jaan, a.id)).rejects.toThrow(
      "Everyone stays",
    );
    const { channels } = await sidebar(db, liis);
    expect(channels.map((item) => item.name)).toEqual(["general"]);
  });

  it("cleans names and refuses a taken one", async () => {
    const made = await createChannel(db, jaan, { name: "#Design Review!" });
    expect(made.name).toBe("design-review");
    await expect(
      createChannel(db, mari, { name: "design review" }),
    ).rejects.toThrow("exists already");
  });

  it("hides another workspace's channels and others' direct messages", async () => {
    const general = await ensureDefaultChannel(db, mari);
    await expect(getChannel(db, stranger, general.id)).rejects.toThrow(
      "No such channel",
    );
    const direct = await openDirect(db, mari, jaan.userId);
    expect((await openDirect(db, jaan, mari.userId)).id).toBe(direct.id);
    await expect(getChannel(db, liis, direct.id)).rejects.toThrow(
      "No such channel",
    );
    await expect(openDirect(db, mari, stranger.userId)).rejects.toThrow(
      "No such person",
    );
  });
});

describe("messages", () => {
  it("stores mentions as ids and gives notices only to the people mentioned", async () => {
    const general = await ensureDefaultChannel(db, mari);
    const sent = await sendMessage(db, mari, {
      channelId: general.id,
      body: "Hi @Liis Lepp and @nobody",
    });
    expect(sent.body).toBe(`Hi <@${liis.userId}> and @nobody`);
    const forLiis = (await sidebar(db, liis)).channels.find(
      (item) => item.id === general.id,
    )!;
    const forJaan = (await sidebar(db, jaan)).channels.find(
      (item) => item.id === general.id,
    )!;
    expect(forLiis).toMatchObject({ unread: true, notices: 1 });
    expect(forJaan).toMatchObject({ unread: true, notices: 0 });
    const forMari = (await sidebar(db, mari)).channels.find(
      (item) => item.id === general.id,
    )!;
    expect(forMari).toMatchObject({ unread: false, notices: 0 });

    await markRead(db, liis, general.id, sent.seq);
    await markRead(db, liis, general.id, 1);
    expect(
      (await sidebar(db, liis)).channels.find((item) => item.id === general.id),
    ).toMatchObject({ unread: false, notices: 0 });
    expect((await activity(db, liis, {})).items[0]).toMatchObject({
      id: sent.id,
      mentioned: true,
    });
  });

  it("stores a resent id once", async () => {
    const general = await ensureDefaultChannel(db, jaan);
    const id = randomUUID();
    const first = await sendMessage(db, jaan, {
      id,
      channelId: general.id,
      body: "once",
    });
    const again = await sendMessage(db, jaan, {
      id,
      channelId: general.id,
      body: "once",
    });
    expect(again.seq).toBe(first.seq);
    await expect(
      sendMessage(db, liis, { id, channelId: general.id, body: "taken" }),
    ).rejects.toThrow("taken");
  });

  it("counts replies and tells the people in the thread", async () => {
    const general = await ensureDefaultChannel(db, jaan);
    const root = await sendMessage(db, jaan, {
      channelId: general.id,
      body: "Lunch?",
    });
    await sendMessage(db, liis, {
      channelId: general.id,
      parentId: root.id,
      body: "Yes",
    });
    const last = await sendMessage(db, mari, {
      channelId: general.id,
      parentId: root.id,
      body: "Me too",
    });
    const thread = await getThread(db, jaan, root.id);
    expect(thread.root.replyCount).toBe(2);
    expect(thread.replies.map((item) => item.body)).toEqual(["Yes", "Me too"]);
    const jaanSees = (await activity(db, jaan, {})).items.map(
      (item) => item.id,
    );
    const liisSees = (await activity(db, liis, {})).items.map(
      (item) => item.id,
    );
    expect(jaanSees).toContain(last.id);
    expect(liisSees).toContain(last.id);
    const page = await listMessages(db, jaan, { channelId: general.id });
    expect(page.messages.map((item) => item.id)).not.toContain(last.id);
  });

  it("lets only the author edit and keeps a deleted message with replies as a placeholder", async () => {
    const general = await ensureDefaultChannel(db, jaan);
    const root = await sendMessage(db, jaan, {
      channelId: general.id,
      body: "Draft",
    });
    await expect(
      editMessage(db, liis, { id: root.id, body: "x" }),
    ).rejects.toThrow("only your own");
    const edited = await editMessage(db, jaan, {
      id: root.id,
      body: "Final @Mari Tamm",
    });
    expect(edited.editedAt).not.toBeNull();
    expect(edited.body).toBe(`Final <@${mari.userId}>`);
    await sendMessage(db, liis, {
      channelId: general.id,
      parentId: root.id,
      body: "ok",
    });
    await expect(deleteMessage(db, liis, root.id)).rejects.toThrow(
      "only your own",
    );
    await deleteMessage(db, mari, root.id);
    const page = await listMessages(db, jaan, { channelId: general.id });
    const placeholder = page.messages.find((item) => item.id === root.id)!;
    expect(placeholder).toMatchObject({ deleted: true, body: "" });
  });

  it("keeps direct messages and their mentions between their people", async () => {
    const direct = await openDirect(db, mari, jaan.userId);
    const sent = await sendMessage(db, mari, {
      channelId: direct.id,
      body: "Ask @Liis Lepp about it",
    });
    expect(sent.body).toBe("Ask @Liis Lepp about it");
    await expect(
      sendMessage(db, liis, { channelId: direct.id, body: "hi" }),
    ).rejects.toThrow("No such channel");
    expect(
      (await sidebar(db, jaan)).directs.find((item) => item.id === direct.id),
    ).toMatchObject({ unread: true, notices: 1, people: [mari.userId] });
  });

  it("pages older messages", async () => {
    const room = await createChannel(db, liis, { name: "paging" });
    for (let i = 1; i <= 5; i++)
      await sendMessage(db, liis, { channelId: room.id, body: `m${i}` });
    const first = await listMessages(db, liis, {
      channelId: room.id,
      limit: 2,
    });
    expect(first.messages.map((item) => item.body)).toEqual(["m4", "m5"]);
    const second = await listMessages(db, liis, {
      channelId: room.id,
      limit: 2,
      cursor: first.olderCursor,
    });
    expect(second.messages.map((item) => item.body)).toEqual(["m2", "m3"]);
  });
});

describe("sync", () => {
  it("returns everything first, then only changes", async () => {
    const full = await pull(db, liis);
    expect(full.full).toBe(true);
    expect(full.channels.some((item) => item.kind === "direct")).toBe(false);
    const room = full.channels.find((item) => item.name === "paging")!;
    const next = await pull(db, liis, full.cursor);
    expect(next.full).toBe(false);
    const sent = await sendMessage(db, liis, {
      channelId: room.id,
      body: "new",
    });
    const changes = await pull(db, liis, next.cursor);
    expect(changes.messages.map((item) => item.id)).toContain(sent.id);
    expect(changes.messages.length).toBeLessThan(full.messages.length);
    expect((await pull(db, jaan, full.cursor)).full).toBe(true);
  });
});
