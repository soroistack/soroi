import { randomUUID } from "node:crypto";
import type { EntryInput } from "~/features/entries/server/service";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listActivity } from "~/features/activity/server/service";
import {
  deleteEntry,
  getGroup,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import { createGroup, updatePerson } from "~/features/groups/server/service";
import { handleMcpRequest } from "~/features/mcp/server/mcp-server";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const mari = { userId: randomUUID(), workspaceId };
const jaan = { userId: randomUUID(), workspaceId };
const stranger = { userId: randomUUID(), workspaceId: otherWorkspace };

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test'), (${otherWorkspace}, 'Other')`,
  );
  for (const [actor, name] of [
    [mari, "Mari Tamm"],
    [jaan, "Jaan Kask"],
    [stranger, "Stranger"],
  ] as const) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, ${name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${actor.workspaceId}, ${actor.userId}, 'member')`,
    );
  }
});

afterAll(async () => {
  await db.execute(
    sql`delete from split.share where entry_id in (select e.id from split.entry e join split.group g on g.id = e.group_id where g.created_by in (${mari.userId}, ${jaan.userId}, ${stranger.userId}))`,
  );
  await db.execute(
    sql`delete from split.group where created_by in (${mari.userId}, ${jaan.userId}, ${stranger.userId})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await pool.end();
});

async function trip() {
  const { id } = await createGroup(db, mari, {
    name: "Trip",
    currency: "EUR",
    people: [{ name: "Mari", userId: mari.userId }, { name: "Toomas" }],
  });
  const data = await getGroup(db, mari, id);
  const [m, t] = data.people.map((item) => item.id) as [string, string];
  const dinner = (amount: number): EntryInput => ({
    groupId: id,
    kind: "expense",
    title: "Dinner",
    amount,
    day: "2026-12-01",
    payers: [{ personId: m, paid: amount }],
    split: {
      mode: "equal",
      parts: [
        { personId: m, value: 1 },
        { personId: t, value: 1 },
      ],
    },
  });
  return { id, m, t, dinner };
}

const texts = async (groupId: string) =>
  (await listActivity(db, mari, { groupId })).items.map((item) => [
    item.actorName,
    item.text,
    ...item.changes,
  ]);

describe("activity", () => {
  it("logs who changed what, newest first", async () => {
    const { id, t, dinner } = await trip();
    // Jaan sees and changes the group once a person in it links to him.
    await updatePerson(db, mari, t, { name: "Toomas", userId: jaan.userId });
    const { id: entryId } = await saveEntry(db, mari, dinner(9000));
    await saveEntry(db, jaan, { ...dinner(9600), entryId });
    await saveEntry(db, jaan, { ...dinner(9600), entryId });
    await deleteEntry(db, jaan, entryId);
    await restoreEntry(db, mari, entryId);

    expect(await texts(id)).toEqual([
      ["Mari Tamm", 'brought back "Dinner" (€96.00)'],
      ["Jaan Kask", 'deleted "Dinner" (€96.00)'],
      ["Jaan Kask", 'edited "Dinner" (€96.00)', "amount €90.00 → €96.00"],
      ["Mari Tamm", 'added "Dinner" (€90.00), paid by Mari'],
      ["Mari Tamm", "linked Toomas to Jaan Kask"],
      ["Mari Tamm", "created the group with Mari, Toomas"],
    ]);
  });

  it("shows the log only to people in the group", async () => {
    const { id } = await trip();
    expect((await listActivity(db, stranger, {})).items).toEqual([]);
    expect((await listActivity(db, stranger, { groupId: id })).items).toEqual(
      [],
    );
    const all = await listActivity(db, mari, {});
    const mine = all.items.filter((item) => item.groupId === id);
    expect(mine.map((item) => [item.isYou, item.groupName])).toEqual([
      [true, "Trip"],
    ]);
  });

  it("pages with a cursor without gaps or repeats", async () => {
    const { id, dinner } = await trip();
    for (const amount of [1000, 2000, 3000, 4000])
      await saveEntry(db, mari, dinner(amount));
    const first = await listActivity(db, mari, { groupId: id, limit: 2 });
    const second = await listActivity(db, mari, {
      groupId: id,
      limit: 2,
      cursor: first.nextCursor,
    });
    const third = await listActivity(db, mari, {
      groupId: id,
      limit: 2,
      cursor: second.nextCursor,
    });
    const ids = [...first.items, ...second.items, ...third.items].map(
      (item) => item.id,
    );
    expect(new Set(ids).size).toBe(5);
    expect(third.nextCursor).toBeNull();
  });

  it("names the agent for changes over MCP", async () => {
    const token = signRelayToken(env.AUTH_SECRET, {
      app: "split",
      userId: mari.userId,
      workspaceId,
      access: "write",
      connectionId: randomUUID(),
      clientName: "Claude Code",
    });
    const call = async (name: string, args: Record<string, unknown>) => {
      const response = await handleMcpRequest(
        new Request("http://split.soroi.localhost/mcp", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "MCP-Protocol-Version": "2025-06-18",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "tools/call",
            params: { name, arguments: args },
          }),
        }),
      );
      const body = (await response.json()) as {
        result: { content: { text: string }[] };
      };
      return body.result.content[0]?.text ?? "";
    };
    await call("create_group", { name: "Agent trip", people: ["me", "Kati"] });
    await call("add_expense", {
      group: "Agent trip",
      title: "Tickets",
      amount: 20,
      paidBy: "Kati",
    });
    const log = await call("read_activity", { group: "Agent trip" });
    expect(log).toContain('"who": "Mari Tamm via Claude Code"');
    expect(log).toContain('added \\"Tickets\\" (€20.00), paid by Kati');
  });
});
