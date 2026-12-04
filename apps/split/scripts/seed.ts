import type { EntryInput } from "~/features/entries/server/service";
import { and, eq, inArray, sql } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/service";
import {
  deleteEntry,
  restoreEntry,
  saveEntry,
} from "~/features/entries/server/service";
import { deleteGroup } from "~/features/groups/server/service";
import { db, pool } from "~/platform/db";
import { entry, group, person } from "~/platform/schema";

// Demo groups in Acme. The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
// Fixed group and person ids make a second run replace the demo data and keep links stable.
const WORKSPACE = "Acme";
const id = (n: number) =>
  `5b170000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

const [workspace] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
).rows;
if (!workspace)
  throw new Error("No Acme workspace. Run `pnpm seed` in apps/account first.");
const users = Object.fromEntries(
  (
    await db.execute<{ id: string; email: string }>(
      sql`select id, email from auth.users where email in ('mari@soroi.test', 'jaan@soroi.test', 'liis@soroi.test')`,
    )
  ).rows.map((row) => [row.email.split("@")[0]!, row.id]),
);
if (!users.mari || !users.jaan || !users.liis)
  throw new Error(
    "No Mari, Jaan or Liis. Run `pnpm seed` in apps/account first.",
  );
const actor = { userId: users.mari, workspaceId: workspace.id };

type Person = { id: string; name: string; userId?: string };
type DemoGroup = {
  id: string;
  name: string;
  currency: string;
  people: Person[];
  entries: DemoEntry[];
};
// draft: the first save, fixed later with an edit. via: added by an agent over MCP.
type DemoEntry = Omit<EntryInput, "groupId"> & {
  draft?: Partial<Omit<EntryInput, "groupId">>;
  via?: string;
};

// Days count back from today, so the demo always looks recent.
const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const equal = (...ids: string[]) => ({
  mode: "equal" as const,
  parts: ids.map((personId) => ({ personId, value: 1 })),
});
const by = (personId: string, paid: number) => [{ personId, paid }];

const P = {
  mari: id(11),
  jaan: id(12),
  liis: id(13),
  toomas: id(14),
  mari2: id(21),
  kertu: id(22),
  mari3: id(31),
  jaan3: id(32),
  anna: id(33),
  erik: id(34),
};

const groups: DemoGroup[] = [
  {
    id: id(1),
    name: "Trip to Tartu",
    currency: "EUR",
    people: [
      { id: P.mari, name: "Mari", userId: users.mari },
      { id: P.jaan, name: "Jaan", userId: users.jaan },
      { id: P.liis, name: "Liis", userId: users.liis },
      { id: P.toomas, name: "Toomas" },
    ],
    entries: [
      {
        kind: "expense",
        title: "Train tickets",
        amount: 5760,
        day: daysAgo(9),
        payers: by(P.mari, 5760),
        split: equal(P.mari, P.jaan, P.liis, P.toomas),
      },
      {
        kind: "expense",
        title: "Hotel Lydia, 2 nights",
        amount: 31800,
        day: daysAgo(8),
        draft: {
          title: "Hotel",
          amount: 30000,
          payers: [
            { personId: P.jaan, paid: 20000 },
            { personId: P.liis, paid: 10000 },
          ],
        },
        payers: [
          { personId: P.jaan, paid: 20000 },
          { personId: P.liis, paid: 11800 },
        ],
        split: equal(P.mari, P.jaan, P.liis, P.toomas),
      },
      {
        kind: "expense",
        title: "Dinner at Werner",
        amount: 11840,
        day: daysAgo(8),
        note: "Toomas had the tasting menu.",
        payers: by(P.liis, 11840),
        split: {
          mode: "shares",
          parts: [
            { personId: P.mari, value: 1 },
            { personId: P.jaan, value: 1 },
            { personId: P.liis, value: 1 },
            { personId: P.toomas, value: 2 },
          ],
        },
      },
      {
        kind: "expense",
        title: "AHHAA science centre",
        amount: 5400,
        day: daysAgo(7),
        payers: by(P.mari, 5400),
        split: equal(P.mari, P.jaan, P.liis),
      },
      {
        kind: "expense",
        title: "Taxi to the station",
        amount: 1800,
        day: daysAgo(7),
        payers: by(P.toomas, 1800),
        split: {
          mode: "exact",
          parts: [
            { personId: P.mari, value: 600 },
            { personId: P.jaan, value: 600 },
            { personId: P.toomas, value: 600 },
          ],
        },
      },
      {
        kind: "payment",
        title: "Toomas paid Jaan",
        amount: 5000,
        day: daysAgo(2),
        payers: by(P.toomas, 5000),
        split: { mode: "exact", parts: [{ personId: P.jaan, value: 5000 }] },
      },
    ],
  },
  {
    id: id(2),
    name: "Flat on Kadaka tee",
    currency: "EUR",
    people: [
      { id: P.mari2, name: "Mari", userId: users.mari },
      { id: P.kertu, name: "Kertu" },
    ],
    entries: [
      {
        kind: "expense",
        title: "Rent, December",
        amount: 95000,
        day: daysAgo(3),
        payers: by(P.mari2, 95000),
        split: {
          mode: "percent",
          parts: [
            { personId: P.mari2, value: 60 },
            { personId: P.kertu, value: 40 },
          ],
        },
      },
      {
        kind: "expense",
        title: "Electricity",
        amount: 8437,
        day: daysAgo(5),
        payers: by(P.kertu, 8437),
        split: equal(P.mari2, P.kertu),
      },
      {
        kind: "expense",
        title: "Groceries",
        amount: 6215,
        day: daysAgo(1),
        via: "Claude Code",
        payers: by(P.kertu, 6215),
        split: equal(P.mari2, P.kertu),
      },
    ],
  },
  {
    id: id(3),
    name: "Ski week in Åre",
    currency: "SEK",
    people: [
      { id: P.mari3, name: "Mari", userId: users.mari },
      { id: P.jaan3, name: "Jaan", userId: users.jaan },
      { id: P.anna, name: "Anna" },
      { id: P.erik, name: "Erik" },
    ],
    entries: [
      {
        kind: "expense",
        title: "Cabin",
        amount: 1_640_000,
        day: daysAgo(40),
        payers: by(P.anna, 1_640_000),
        split: equal(P.mari3, P.jaan3, P.anna, P.erik),
      },
      ...[P.mari3, P.jaan3, P.erik].map((from) => ({
        kind: "payment" as const,
        title: "Paid Anna back",
        amount: 410_000,
        day: daysAgo(30),
        payers: by(from, 410_000),
        split: {
          mode: "exact" as const,
          parts: [{ personId: P.anna, value: 410_000 }],
        },
      })),
    ],
  },
];

const known = await db
  .select({ id: group.id })
  .from(group)
  .where(
    inArray(
      group.id,
      groups.map((item) => item.id),
    ),
  );
for (const row of known) await deleteGroup(db, actor, row.id);

const userOf = new Map(
  groups.flatMap((item) => item.people.map((who) => [who.id, who.userId])),
);
// Members write their own entries. Guests have no login, so Mari writes theirs.
const actorOf = (personId: string | undefined, via?: string) => ({
  ...actor,
  userId: (personId && userOf.get(personId)) || users.mari!,
  via,
});

for (const item of groups) {
  await db.insert(group).values({
    id: item.id,
    workspaceId: workspace.id,
    name: item.name,
    currency: item.currency,
    createdBy: users.mari,
  });
  await db.insert(person).values(
    item.people.map((who, position) => ({
      id: who.id,
      groupId: item.id,
      name: who.name,
      userId: who.userId ?? null,
      position,
    })),
  );
  await logActivity(db, actor, {
    groupId: item.id,
    kind: "group_created",
    text: `created the group with ${item.people.map((who) => who.name).join(", ")}`,
  });
  for (const { draft, via, ...entry } of item.entries) {
    const writer = actorOf(entry.payers[0]?.personId, via);
    const made = await saveEntry(db, writer, {
      ...entry,
      ...draft,
      groupId: item.id,
    });
    if (draft)
      await saveEntry(db, actorOf(entry.payers.at(-1)?.personId), {
        ...entry,
        entryId: made.id,
        groupId: item.id,
      });
  }
}

// A few more changes, so the activity log shows deletes and Undo.
const tartu = groups[0]!;
const duplicate = await saveEntry(db, actorOf(P.jaan), {
  ...tartu.entries[0]!,
  groupId: tartu.id,
});
await deleteEntry(db, actorOf(P.jaan), duplicate.id);
const [ahhaa] = await db
  .select({ id: entry.id })
  .from(entry)
  .where(
    and(eq(entry.groupId, tartu.id), eq(entry.title, "AHHAA science centre")),
  );
await deleteEntry(db, actorOf(P.liis), ahhaa!.id);
await restoreEntry(db, actorOf(P.liis), ahhaa!.id);

// Times as if each change came on the entry's own day, in the evening.
await db.execute(sql`
  update split.activity a
  set created_at = (coalesce(e.day, first_day.day - 1)::timestamp
    + interval '18 hours'
    + a2.rank * interval '7 minutes') at time zone 'Europe/Tallinn'
  from (
    select id, entry_id, group_id,
      row_number() over (partition by group_id order by created_at) as rank
    from split.activity
  ) a2
  left join split.entry e on e.id = a2.entry_id
  join lateral (
    select min(day) as day from split.entry where group_id = a2.group_id
  ) first_day on true
  where a.id = a2.id
    and a.group_id in (${sql.join(
      groups.map((item) => sql`${item.id}::uuid`),
      sql`, `,
    )})
`);

await pool.end();
console.info(`Seeded ${groups.length} groups in ${WORKSPACE}.`);
