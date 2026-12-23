import { randomUUID } from "node:crypto";
import type { RelayClaims } from "@soroi/mcp";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entrySaveInput } from "~/features/entries/server/inputs";
import { getReceipt } from "~/features/entries/server/receipts";
import {
  deleteEntry,
  getGroup,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import {
  addPerson,
  createGroup,
  listGroups,
  removePerson,
  updateGroup,
} from "~/features/groups/server/service";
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
  for (const actor of [mari, jaan, stranger]) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${actor.userId}, ${`${actor.userId}@soroi.test`}, 'Person')`,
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

async function tripGroup() {
  const { id } = await createGroup(db, mari, {
    name: "Trip",
    currency: "EUR",
    people: [
      { name: "Mari", userId: mari.userId },
      { name: "Jaan", userId: jaan.userId },
      { name: "Toomas" },
    ],
  });
  const data = await getGroup(db, mari, id);
  const [m, j, t] = data.people.map((item) => item.id) as [
    string,
    string,
    string,
  ];
  return { id, m, j, t };
}

const net = (data: Awaited<ReturnType<typeof getGroup>>) =>
  Object.fromEntries(data.balances.map((row) => [row.personId, row.net]));

describe("groups", () => {
  it("shows a group only to the people linked in it", async () => {
    const { id } = await tripGroup();
    await expect(getGroup(db, stranger, id)).rejects.toThrow(/not found/);
    expect((await listGroups(db, stranger)).some((row) => row.id === id)).toBe(
      false,
    );
  });

  it("links a stranger only by e-mail", async () => {
    await expect(
      createGroup(db, mari, {
        name: "Bad",
        currency: "EUR",
        people: [{ name: "Stranger", userId: stranger.userId }],
      }),
    ).rejects.toThrow(/by e-mail/);
  });

  it("marks the viewer's own person and balance", async () => {
    const g = await tripGroup();
    await saveEntry(db, mari, {
      groupId: g.id,
      kind: "expense",
      title: "Train",
      amount: 3000,
      day: "2026-12-01",
      payers: [{ personId: g.m, paid: 3000 }],
      split: {
        mode: "equal",
        parts: [g.m, g.j, g.t].map((personId) => ({ personId, value: 1 })),
      },
    });
    const forJaan = await getGroup(db, jaan, g.id);
    expect(forJaan.people.find((item) => item.isYou)?.id).toBe(g.j);
    const list = await listGroups(db, jaan);
    expect(list.find((row) => row.id === g.id)?.myNet).toBe(-1000);
    expect((await listGroups(db, mari)).find((r) => r.id === g.id)?.myNet).toBe(
      2000,
    );
  });

  it("changes the currency only while there are no entries", async () => {
    const g = await tripGroup();
    await updateGroup(db, mari, g.id, { currency: "SEK" });
    expect((await getGroup(db, mari, g.id)).currency).toBe("SEK");
    await saveEntry(db, mari, {
      groupId: g.id,
      kind: "payment",
      title: "",
      amount: 100,
      day: "2026-12-01",
      payers: [{ personId: g.j, paid: 100 }],
      split: { mode: "exact", parts: [{ personId: g.m, value: 100 }] },
    });
    await expect(
      updateGroup(db, mari, g.id, { currency: "EUR" }),
    ).rejects.toThrow(/no expenses/);
  });
});

describe("entries", () => {
  it("balances expenses with several payers and payments", async () => {
    const g = await tripGroup();
    await saveEntry(db, mari, {
      groupId: g.id,
      kind: "expense",
      title: "Hotel",
      amount: 10000,
      day: "2026-12-01",
      payers: [
        { personId: g.m, paid: 7000 },
        { personId: g.j, paid: 3000 },
      ],
      split: {
        mode: "equal",
        parts: [g.m, g.j, g.t].map((personId) => ({ personId, value: 1 })),
      },
    });
    let data = await getGroup(db, mari, g.id);
    expect(net(data)).toEqual({ [g.m]: 3666, [g.j]: -333, [g.t]: -3333 });
    expect(data.plan).toEqual([
      { from: g.t, to: g.m, amount: 3333 },
      { from: g.j, to: g.m, amount: 333 },
    ]);

    await saveEntry(db, mari, {
      groupId: g.id,
      kind: "payment",
      title: "Toomas paid Mari",
      amount: 3333,
      day: "2026-12-02",
      payers: [{ personId: g.t, paid: 3333 }],
      split: { mode: "exact", parts: [{ personId: g.m, value: 3333 }] },
    });
    data = await getGroup(db, mari, g.id);
    expect(net(data)[g.t]).toBe(0);
    expect(data.spent).toBe(10000);
  });

  it("edits an entry and keeps what was typed", async () => {
    const g = await tripGroup();
    const { id } = await saveEntry(db, mari, {
      groupId: g.id,
      kind: "expense",
      title: "Dinner",
      amount: 9000,
      day: "2026-12-01",
      payers: [{ personId: g.m, paid: 9000 }],
      split: {
        mode: "equal",
        parts: [g.m, g.j].map((personId) => ({ personId, value: 1 })),
      },
    });
    await saveEntry(db, mari, {
      groupId: g.id,
      entryId: id,
      kind: "expense",
      title: "Dinner",
      amount: 9000,
      day: "2026-12-01",
      payers: [{ personId: g.m, paid: 9000 }],
      split: {
        mode: "shares",
        parts: [
          { personId: g.m, value: 1 },
          { personId: g.t, value: 2 },
        ],
      },
    });
    const data = await getGroup(db, mari, g.id);
    expect(data.entries).toHaveLength(1);
    const shares = data.entries[0]!.shares;
    expect(shares.find((row) => row.personId === g.t)).toMatchObject({
      owed: 6000,
      weight: 2,
    });
    expect(shares.some((row) => row.personId === g.j)).toBe(false);
  });

  it("saves an expense once when its answer got lost and the person saves again", async () => {
    const g = await tripGroup();
    const input = {
      id: randomUUID(),
      groupId: g.id,
      kind: "expense" as const,
      title: "Taxi",
      amount: 1200,
      day: "2026-12-01",
      payers: [{ personId: g.m, paid: 1200 }],
      split: {
        mode: "equal" as const,
        parts: [g.m, g.j].map((personId) => ({ personId, value: 1 })),
      },
    };
    await saveEntry(db, mari, entrySaveInput.parse(input));
    await saveEntry(db, mari, entrySaveInput.parse(input));
    await saveEntry(
      db,
      mari,
      entrySaveInput.parse({ ...input, title: "Bolt" }),
    );
    const data = await getGroup(db, mari, g.id);
    expect(data.entries).toMatchObject([{ id: input.id, title: "Bolt" }]);
    expect(net(data)[g.j]).toBe(-600);

    const other = await tripGroup();
    await expect(
      saveEntry(db, mari, {
        ...input,
        groupId: other.id,
        payers: [{ personId: other.m, paid: 1200 }],
        split: { mode: "equal", parts: [{ personId: other.m, value: 1 }] },
      }),
    ).rejects.toThrow("Entry not found.");
  });

  it("refuses bad splits and people from other groups", async () => {
    const g = await tripGroup();
    const other = await tripGroup();
    const base = {
      groupId: g.id,
      kind: "expense" as const,
      title: "Lunch",
      amount: 1000,
      day: "2026-12-01",
      payers: [{ personId: g.m, paid: 1000 }],
    };
    await expect(
      saveEntry(db, mari, {
        ...base,
        split: { mode: "percent", parts: [{ personId: g.m, value: 90 }] },
      }),
    ).rejects.toThrow(/100/);
    await expect(
      saveEntry(db, mari, {
        ...base,
        split: { mode: "equal", parts: [{ personId: other.m, value: 1 }] },
      }),
    ).rejects.toThrow(/not in this group/);
    await expect(
      saveEntry(db, mari, {
        ...base,
        payers: [{ personId: g.m, paid: 900 }],
        split: { mode: "equal", parts: [{ personId: g.m, value: 1 }] },
      }),
    ).rejects.toThrow(/add up/);
  });

  it("deletes with undo, and a person in an entry stays", async () => {
    const g = await tripGroup();
    const { id } = await saveEntry(db, mari, {
      groupId: g.id,
      kind: "expense",
      title: "Taxi",
      amount: 1200,
      day: "2026-12-01",
      payers: [{ personId: g.t, paid: 1200 }],
      split: {
        mode: "equal",
        parts: [g.m, g.t].map((personId) => ({ personId, value: 1 })),
      },
    });
    await expect(removePerson(db, mari, g.t)).rejects.toThrow(/Delete those/);
    await expect(deleteEntry(db, stranger, id)).rejects.toThrow(/not found/);
    await deleteEntry(db, mari, id);
    expect((await getGroup(db, mari, g.id)).entries).toHaveLength(0);
    await restoreEntry(db, mari, id);
    expect(net(await getGroup(db, mari, g.id))[g.t]).toBe(600);

    await deleteEntry(db, mari, id);
    await removePerson(db, mari, g.t);
    const data = await getGroup(db, mari, g.id);
    expect(data.people.map((item) => item.id)).not.toContain(g.t);
    await expect(restoreEntry(db, mari, id)).rejects.toThrow(/not found/);
  });

  it("adds people with their next position", async () => {
    const g = await tripGroup();
    await addPerson(db, mari, g.id, { name: "  Liis  " });
    const data = await getGroup(db, mari, g.id);
    expect(data.people.at(-1)?.name).toBe("Liis");
    await expect(
      addPerson(db, mari, g.id, { name: "Jaan 2", userId: jaan.userId }),
    ).rejects.toThrow(/already in the group/);
  });
});

function claims(access: "read" | "write") {
  return {
    app: "split",
    userId: mari.userId,
    workspaceId,
    access,
    connectionId: randomUUID(),
    clientName: "Claude Code",
  } satisfies RelayClaims;
}

async function rpc(
  method: string,
  params: Record<string, unknown>,
  token?: string,
) {
  return handleMcpRequest(
    new Request("http://split.soroi.localhost/mcp", {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
    signRelayToken(env.AUTH_SECRET, claims("write")),
  );
  const body = (await response.json()) as {
    result: { isError?: boolean; content: { text: string }[] };
  };
  return {
    isError: body.result.isError,
    text: body.result.content[0]?.text ?? "",
  };
}

describe("receipt photos", () => {
  // Only the first bytes matter to the server.
  const jpeg = (tail: string) =>
    `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(tail)]).toString("base64")}`;

  it("keeps one photo per expense, for the people of the group", async () => {
    const g = await tripGroup();
    const input = {
      groupId: g.id,
      kind: "expense" as const,
      title: "Groceries",
      amount: 2340,
      day: "2026-12-01",
      payers: [{ personId: g.m, paid: 2340 }],
      split: {
        mode: "equal" as const,
        parts: [g.m, g.j].map((personId) => ({ personId, value: 1 })),
      },
    };
    const photoOf = async () =>
      (await getGroup(db, jaan, g.id)).entries[0]!.receiptId;

    await expect(
      saveEntry(db, mari, {
        ...input,
        receipt: `data:image/jpeg;base64,${btoa("<svg onload=alert(1)>")}`,
      }),
    ).rejects.toThrow(/JPEG, PNG or WebP/);

    const { id } = await saveEntry(db, mari, { ...input, receipt: jpeg("a") });
    const first = (await photoOf())!;
    expect(await getReceipt(db, jaan, first)).toBe(jpeg("a"));
    await expect(getReceipt(db, stranger, first)).rejects.toThrow(/not found/);

    // An edit without a photo keeps it.
    await saveEntry(db, jaan, { ...input, entryId: id, title: "Food" });
    expect(await photoOf()).toBe(first);

    await saveEntry(db, jaan, { ...input, entryId: id, receipt: jpeg("b") });
    const second = (await photoOf())!;
    expect(await getReceipt(db, mari, second)).toBe(jpeg("b"));
    await expect(getReceipt(db, mari, first)).rejects.toThrow(/not found/);

    await saveEntry(db, mari, { ...input, entryId: id, receipt: null });
    expect(await photoOf()).toBeNull();
  });
});

describe("mcp", () => {
  it("refuses requests without Account's relay token", async () => {
    expect((await rpc("tools/list", {})).status).toBe(401);
  });

  it("hides write tools with read access", async () => {
    const response = await rpc(
      "tools/list",
      {},
      signRelayToken(env.AUTH_SECRET, claims("read")),
    );
    const body = (await response.json()) as {
      result: { tools: { name: string }[] };
    };
    const names = body.result.tools.map((tool) => tool.name);
    expect(names).toContain("read_group");
    expect(names).not.toContain("add_expense");
  });

  it("creates a group, adds an expense and settles up by name", async () => {
    const made = await call("create_group", {
      name: "MCP trip",
      people: ["me", "Kati"],
    });
    expect(made.isError).toBeFalsy();
    const added = await call("add_expense", {
      group: "MCP trip",
      title: "Tickets",
      amount: 24.5,
      paidBy: "me",
    });
    expect(added.isError).toBeFalsy();
    expect(added.text).toContain('"from": "Kati"');
    expect(added.text).toContain('"amount": "12.25 EUR"');

    const wrong = await call("add_expense", {
      group: "MCP trip",
      title: "Snacks",
      amount: 5,
      paidBy: "Nobody",
    });
    expect(wrong.isError).toBe(true);
    expect(wrong.text).toContain("Not in the group: Nobody");

    const paid = await call("record_payment", {
      group: "MCP trip",
      from: "Kati",
      to: "me",
      amount: 12.25,
    });
    expect(paid.text).toContain('"settleUp": []');
  });
});
