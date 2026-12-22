import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createChannel,
  ensureDefaultChannel,
  openDirect,
  updateChannel,
} from "~/features/channels/server/service";
import { setReaction } from "~/features/emojis/server/reactions";
import {
  addEmoji,
  deleteEmoji,
  listEmojis,
} from "~/features/emojis/server/service";
import { filePath } from "~/features/files/server/storage";
import {
  deleteMessage,
  listMessages,
  sendMessage,
} from "~/features/messages/server/service";
import { pull } from "~/features/sync/server/pull";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const person = (isAdmin: boolean, ws = workspaceId): Actor => ({
  userId: randomUUID(),
  workspaceId: ws,
  isAdmin,
});
const mari = person(true);
const jaan = person(false);
const liis = person(false);
const stranger = person(false, otherWorkspace);

// The smallest PNG and GIF headers are enough: the server checks the first bytes.
const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13,
]);
const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);

beforeAll(async () => {
  for (const id of [workspaceId, otherWorkspace])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, 'Emoji test')`,
    );
  for (const who of [mari, jaan, liis, stranger]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${who.userId}, ${`${who.userId}@soroi.test`}, 'Test')`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${who.workspaceId}, ${who.userId}, ${who.isAdmin ? "owner" : "member"})`,
    );
  }
});

afterAll(async () => {
  await db.execute(
    sql`delete from chat.emoji where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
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

describe("workspace emojis", () => {
  it("saves an image under a free name, per workspace", async () => {
    const saved = await addEmoji(db, jaan, { name: ":Party:", bytes: png });
    expect(saved.name).toBe("party");
    expect(await readFile(filePath(saved.id))).toHaveLength(png.length);
    await expect(
      addEmoji(db, liis, { name: "party", bytes: png }),
    ).rejects.toThrow(":party: is taken.");
    await addEmoji(db, stranger, { name: "party", bytes: png });
    expect((await listEmojis(db, workspaceId)).map((e) => e.name)).toEqual([
      "party",
    ]);
  });

  it("refuses bad names and other files", async () => {
    await expect(addEmoji(db, jaan, { name: "a", bytes: png })).rejects.toThrow(
      "2 to 32 characters",
    );
    await expect(
      addEmoji(db, jaan, { name: "photo", bytes: jpeg }),
    ).rejects.toThrow("not a PNG, GIF or WebP");
    await expect(
      addEmoji(db, jaan, { name: "big", bytes: new Uint8Array(300_000) }),
    ).rejects.toThrow("bigger than 256 KB");
  });

  it("stops at the workspace limit, also for parallel uploads", async () => {
    const full = person(false, randomUUID());
    await db.execute(
      sql`insert into chat.emoji (workspace_id, name, type, size, creator_id) select ${full.workspaceId}, 'e' || n, 'image/png', 1, ${full.userId} from generate_series(10, 1008) n`,
    );
    const results = await Promise.allSettled(
      ["one", "two", "three"].map((name) =>
        addEmoji(db, full, { name, bytes: png }),
      ),
    );
    const saved = await listEmojis(db, full.workspaceId);
    await db.execute(
      sql`delete from chat.emoji where workspace_id = ${full.workspaceId}`,
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(saved).toHaveLength(1000);
  });

  it("lets only the uploader or an admin delete one", async () => {
    const saved = await addEmoji(db, jaan, { name: "gone", bytes: png });
    await expect(deleteEmoji(db, liis, saved.id)).rejects.toThrow(
      "Only its uploader",
    );
    await deleteEmoji(db, mari, saved.id);
    await expect(readFile(filePath(saved.id))).rejects.toThrow();
  });
});

describe("reactions", () => {
  it("keeps who reacted with what, and sync brings it", async () => {
    const general = await ensureDefaultChannel(db, mari);
    await ensureDefaultChannel(db, jaan);
    const sent = await sendMessage(db, mari, {
      channelId: general.id,
      body: "Ship it :party:",
    });
    const before = await pull(db, jaan, null);
    await Promise.all([
      setReaction(db, jaan, { messageId: sent.id, emoji: "👍", on: true }),
      setReaction(db, liis, { messageId: sent.id, emoji: "👍", on: true }),
      setReaction(db, liis, { messageId: sent.id, emoji: ":party:", on: true }),
    ]);
    const [row] = (await listMessages(db, jaan, { channelId: general.id }))
      .messages;
    expect(row!.reactions).toHaveLength(2);
    expect(
      [...row!.reactions.find((r) => r.emoji === "👍")!.userIds].sort(),
    ).toEqual([jaan.userId, liis.userId].sort());
    const after = await pull(db, jaan, before.cursor);
    expect(after.messages.find((m) => m.id === sent.id)?.reactions).toEqual(
      row!.reactions,
    );

    await setReaction(db, liis, {
      messageId: sent.id,
      emoji: ":party:",
      on: false,
    });
    const [again] = (await listMessages(db, jaan, { channelId: general.id }))
      .messages;
    expect(again!.reactions.map((r) => r.emoji)).toEqual(["👍"]);
  });

  it("refuses unknown emojis, text, deleted messages and archived channels", async () => {
    const room = await createChannel(db, mari, { name: `react-${Date.now()}` });
    const sent = await sendMessage(db, mari, { channelId: room.id, body: "x" });
    await expect(
      setReaction(db, jaan, { messageId: sent.id, emoji: ":nope:", on: true }),
    ).rejects.toThrow("No emoji :nope:");
    await expect(
      setReaction(db, jaan, { messageId: sent.id, emoji: "yes", on: true }),
    ).rejects.toThrow("React with one emoji");
    await updateChannel(db, mari, room.id, { archived: true });
    await expect(
      setReaction(db, jaan, { messageId: sent.id, emoji: "👍", on: true }),
    ).rejects.toThrow("archived");

    const general = await ensureDefaultChannel(db, mari);
    const gone = await sendMessage(db, mari, {
      channelId: general.id,
      body: "y",
    });
    await deleteMessage(db, mari, gone.id);
    await expect(
      setReaction(db, jaan, { messageId: gone.id, emoji: "👍", on: true }),
    ).rejects.toThrow("No such message");
  });

  it("keeps a direct message's reactions to its people", async () => {
    const direct = await openDirect(db, mari, jaan.userId);
    const sent = await sendMessage(db, mari, {
      channelId: direct.id,
      body: "hi",
    });
    await expect(
      setReaction(db, liis, { messageId: sent.id, emoji: "👍", on: true }),
    ).rejects.toThrow();
    await expect(
      setReaction(db, stranger, { messageId: sent.id, emoji: "👍", on: true }),
    ).rejects.toThrow();
  });
});
