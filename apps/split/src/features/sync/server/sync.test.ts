import { randomUUID } from "node:crypto";
import type { Mutation } from "~/features/sync/server/push";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activity } from "~/features/activity/server/schema";
import {
  deleteEntry,
  getGroup,
  saveEntry,
} from "~/features/entries/server/service";
import { createGroup, removePerson } from "~/features/groups/server/service";
import { pull } from "~/features/sync/server/pull";
import { push } from "~/features/sync/server/push";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const mari = { userId: randomUUID(), workspaceId };
const jaan = { userId: randomUUID(), workspaceId };
const stranger = { userId: randomUUID(), workspaceId: otherWorkspace };
const phone = "mari-phone-1";
const laptop = "jaan-laptop-1";

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Sync'), (${otherWorkspace}, 'Other')`,
  );
  for (const [actor, name] of [
    [mari, "Mari"],
    [jaan, "Jaan"],
    [stranger, "Eve"],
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
    sql`delete from split.removed where group_id not in (select id from split.group)`,
  );
  await db.execute(
    sql`delete from split.pushed where user_id in (${mari.userId}, ${jaan.userId}, ${stranger.userId})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await pool.end();
});

async function flatGroup() {
  const { id } = await createGroup(db, mari, {
    name: "Flat",
    currency: "EUR",
    people: [
      { name: "Mari", userId: mari.userId },
      { name: "Jaan", userId: jaan.userId },
    ],
  });
  const data = await getGroup(db, mari, id);
  const [m, j] = data.people.map((item) => item.id) as [string, string];
  return { id, m, j };
}

const dinner = (groupId: string, m: string, j: string, amount = 4000) => ({
  groupId,
  kind: "expense" as const,
  title: "Dinner",
  amount,
  day: "2026-12-05",
  payers: [{ personId: m, paid: amount }],
  split: {
    mode: "equal" as const,
    parts: [
      { personId: m, value: 1 },
      { personId: j, value: 1 },
    ],
  },
});

const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

describe("pull", () => {
  it("gives everything first, then only what changed", async () => {
    const flat = await flatGroup();
    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));

    const first = await pull(db, mari);
    expect(first.full).toBe(true);
    expect(ids(first.groups)).toContain(flat.id);
    expect(first.people.filter((p) => p.groupId === flat.id)).toHaveLength(2);
    const got = first.entries.find((item) => item.id === saved.id)!;
    expect(got.revision).toBe(1);
    expect(got.shares).toHaveLength(2);
    expect(first.people.find((p) => p.id === flat.m)!.isYou).toBe(true);
    expect(
      first.activity.filter((a) => a.groupId === flat.id).map((a) => a.kind),
    ).toEqual(["entry_added", "group_created"]);

    const quiet = await pull(db, mari, first.cursor);
    expect(quiet.full).toBe(false);
    expect(quiet.groups).toHaveLength(0);
    expect(quiet.entries).toHaveLength(0);
    expect(quiet.activity).toHaveLength(0);

    await saveEntry(db, jaan, {
      ...dinner(flat.id, flat.m, flat.j, 5000),
      entryId: saved.id,
    });
    const next = await pull(db, mari, quiet.cursor);
    expect(ids(next.entries)).toEqual([saved.id]);
    expect(next.entries[0]!.amount).toBe(5000);
    expect(next.entries[0]!.revision).toBe(2);
    // The group's updatedAt moved, so the group comes too.
    expect(ids(next.groups)).toEqual([flat.id]);
    expect(next.people).toHaveLength(0);
    expect(next.activity.map((a) => [a.kind, a.actorName])).toEqual([
      ["entry_edited", "Jaan"],
    ]);
  });

  it("brings deletes and removals", async () => {
    const flat = await flatGroup();
    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));
    const start = await pull(db, mari);

    await deleteEntry(db, mari, saved.id);
    const afterDelete = await pull(db, mari, start.cursor);
    expect(
      afterDelete.entries.find((e) => e.id === saved.id)!.deletedAt,
    ).not.toBeNull();

    // Removing Jaan purges the deleted entry he was in.
    await removePerson(db, mari, flat.j);
    const afterRemove = await pull(db, mari, afterDelete.cursor);
    expect(afterRemove.removed.people).toEqual([flat.j]);
    expect(afterRemove.removed.entries).toEqual([saved.id]);

    await push(db, mari, {
      clientId: phone,
      mutations: [
        { id: randomUUID(), op: "group.delete", input: { groupId: flat.id } },
      ],
    });
    const afterGroup = await pull(db, mari, afterRemove.cursor);
    // A group the person is no longer in is missing from groupIds, so the app drops it.
    expect(afterGroup.groupIds).not.toContain(flat.id);
    expect(afterGroup.removed.people).toEqual([]);
  });

  it("does not miss a change that commits after the pull", async () => {
    const flat = await flatGroup();
    const before = await pull(db, mari);
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query(
        `update split."group" set name = 'Flat 2' where id = $1`,
        [flat.id],
      );
      const during = await pull(db, mari, before.cursor);
      expect(ids(during.groups)).not.toContain(flat.id);
      await client.query("commit");
      const after = await pull(db, mari, during.cursor);
      expect(after.groups.find((g) => g.id === flat.id)?.name).toBe("Flat 2");
    } finally {
      client.release();
    }
  });

  it("starts over on a cursor of another workspace or a broken one", async () => {
    const mine = await pull(db, mari);
    const theirs = await pull(db, stranger, mine.cursor);
    expect(theirs.full).toBe(true);
    expect(ids(theirs.groups)).not.toEqual(
      expect.arrayContaining(ids(mine.groups)),
    );
    expect((await pull(db, mari, "nonsense")).full).toBe(true);
    expect((await pull(db, mari, `${workspaceId}.99999999999999`)).full).toBe(
      true,
    );
  });
});

describe("push", () => {
  it("makes a group and an entry offline, and saves them once when sent twice", async () => {
    const groupId = randomUUID();
    const m = randomUUID();
    const j = randomUUID();
    const entryId = randomUUID();
    const mutations: Mutation[] = [
      {
        id: randomUUID(),
        op: "group.create",
        input: {
          id: groupId,
          name: "Trip",
          currency: "EUR",
          people: [
            { id: m, name: "Mari", userId: mari.userId },
            { id: j, name: "Jaan" },
          ],
        },
      },
      {
        id: randomUUID(),
        op: "entry.save",
        input: { ...dinner(groupId, m, j), id: entryId },
      },
    ];
    const first = await push(db, mari, { clientId: phone, mutations });
    expect(first.results.map((r) => r.status)).toEqual(["ok", "ok"]);

    const again = await push(db, mari, { clientId: phone, mutations });
    expect(again.results).toEqual(first.results);

    const data = await getGroup(db, mari, groupId);
    expect(data.people.map((p) => p.id)).toEqual([m, j]);
    expect(data.entries.map((e) => e.id)).toEqual([entryId]);
    const log = await db
      .select()
      .from(activity)
      .where(sql`${activity.groupId} = ${groupId}`);
    expect(log).toHaveLength(2);
  });

  it("refuses an edit when someone else changed the entry since", async () => {
    const flat = await flatGroup();
    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));

    // Jaan's laptop saves first.
    const jaanEdit = await push(db, jaan, {
      clientId: laptop,
      mutations: [
        {
          id: randomUUID(),
          op: "entry.save",
          input: {
            ...dinner(flat.id, flat.m, flat.j, 4500),
            id: saved.id,
            baseRevision: 1,
          },
        },
      ],
    });
    expect(jaanEdit.results[0]).toMatchObject({
      status: "ok",
      value: { revision: 2 },
    });

    // Mari's phone edited revision 1 offline, twice.
    const mariEdits = await push(db, mari, {
      clientId: phone,
      mutations: [4800, 4900].map((amount) => ({
        id: randomUUID(),
        op: "entry.save" as const,
        input: {
          ...dinner(flat.id, flat.m, flat.j, amount),
          id: saved.id,
          baseRevision: 1,
        },
      })),
    });
    expect(mariEdits.results.map((r) => r.status)).toEqual([
      "conflict",
      "conflict",
    ]);
    expect(mariEdits.results[0]).toMatchObject({
      message: "Jaan changed this expense after you opened it.",
    });
    const data = await getGroup(db, mari, flat.id);
    expect(data.entries[0]!.amount).toBe(4500);
  });

  it("lets one device's queued edits follow each other", async () => {
    const flat = await flatGroup();
    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));
    const out = await push(db, mari, {
      clientId: phone,
      mutations: [
        ...[4100, 4200].map((amount) => ({
          id: randomUUID(),
          op: "entry.save" as const,
          input: {
            ...dinner(flat.id, flat.m, flat.j, amount),
            id: saved.id,
            baseRevision: 1,
          },
        })),
        {
          id: randomUUID(),
          op: "entry.delete",
          input: { entryId: saved.id, baseRevision: 1 },
        },
      ],
    });
    expect(out.results.map((r) => r.status)).toEqual(["ok", "ok", "ok"]);
    const pulled = await pull(db, mari);
    expect(pulled.entries.find((e) => e.id === saved.id)).toBeUndefined();
  });

  it("refuses an edit of a deleted entry and allows a second delete", async () => {
    const flat = await flatGroup();
    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));
    await deleteEntry(db, jaan, saved.id);
    const out = await push(db, mari, {
      clientId: phone,
      mutations: [
        {
          id: randomUUID(),
          op: "entry.delete",
          input: { entryId: saved.id, baseRevision: 1 },
        },
        {
          id: randomUUID(),
          op: "entry.save",
          input: {
            ...dinner(flat.id, flat.m, flat.j, 100),
            id: saved.id,
            baseRevision: 1,
          },
        },
      ],
    });
    expect(out.results[0]).toEqual({ id: expect.any(String), status: "ok" });
    expect(out.results[1]).toMatchObject({
      status: "conflict",
      message: "Jaan deleted this expense after you opened it.",
    });
  });

  it("refuses writes into other workspaces and entries removed for good", async () => {
    const flat = await flatGroup();
    const out = await push(db, stranger, {
      clientId: "stranger-1",
      mutations: [
        {
          id: randomUUID(),
          op: "person.add",
          input: { groupId: flat.id, id: randomUUID(), name: "Eve" },
        },
      ],
    });
    expect(out.results[0]).toMatchObject({
      status: "rejected",
      message: "Group not found.",
    });

    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));
    await deleteEntry(db, mari, saved.id);
    await removePerson(db, mari, flat.j);
    const back = await push(db, mari, {
      clientId: phone,
      mutations: [
        {
          id: randomUUID(),
          op: "entry.save",
          input: {
            ...dinner(flat.id, flat.m, flat.m),
            split: { mode: "equal", parts: [{ personId: flat.m, value: 1 }] },
            id: saved.id,
          },
        },
      ],
    });
    expect(back.results[0]).toMatchObject({
      status: "rejected",
      message: "This entry was removed for good.",
    });
  });
});

describe("web edits", () => {
  it("refuse a stale revision, and win without one", async () => {
    const flat = await flatGroup();
    const saved = await saveEntry(db, mari, dinner(flat.id, flat.m, flat.j));
    await saveEntry(db, jaan, {
      ...dinner(flat.id, flat.m, flat.j, 4400),
      entryId: saved.id,
      baseRevision: 1,
    });
    await expect(
      saveEntry(db, mari, {
        ...dinner(flat.id, flat.m, flat.j, 4600),
        entryId: saved.id,
        baseRevision: 1,
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "Jaan changed this expense after you opened it.",
    });
    await saveEntry(db, mari, {
      ...dinner(flat.id, flat.m, flat.j, 4500),
      entryId: saved.id,
    });
    await expect(
      saveEntry(db, mari, {
        ...dinner(flat.id, flat.m, flat.j, 4700),
        entryId: saved.id,
        baseRevision: 2,
      }),
    ).rejects.toMatchObject({
      message:
        "You changed this expense on another device after you opened it.",
    });
    const kept = await saveEntry(db, mari, {
      ...dinner(flat.id, flat.m, flat.j, 4600),
      entryId: saved.id,
    });
    expect(kept.revision).toBe(4);
  });
});
