import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listActivity } from "~/features/activity/server/service";
import {
  confirmPayment,
  getGroup,
  saveEntry,
} from "~/features/entries/server/service";
import { createGroup } from "~/features/groups/server/service";
import {
  detailsFor,
  getMine,
  removeMethod,
  requestDetails,
  saveMethod,
  setDefaultMethod,
  setGroupMethod,
} from "~/features/payments/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const mari = { userId: randomUUID() };
const jaan = { userId: randomUUID() };
const stranger = { userId: randomUUID() };
const users = [mari.userId, jaan.userId, stranger.userId];
const IBAN = "EE382200221020145685";

beforeAll(async () => {
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test'), (${otherWorkspace}, 'Other')`,
  );
  for (const [i, userId] of users.entries()) {
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${userId}, ${`${userId}@soroi.test`}, ${["Mari", "Jaan", "Stranger"][i]})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${i < 2 ? workspaceId : otherWorkspace}, ${userId}, 'member')`,
    );
  }
});

afterAll(async () => {
  await db.execute(
    sql`delete from split.share where entry_id in (select e.id from split.entry e join split.group g on g.id = e.group_id where g.created_by in ${users})`,
  );
  await db.execute(sql`delete from split.group where created_by in ${users}`);
  await db.execute(
    sql`delete from split.payment_method where user_id in ${users}`,
  );
  await db.execute(
    sql`delete from split.payment_log where user_id in ${users}`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await pool.end();
});

async function clearMethods(actor: { userId: string }) {
  await db.execute(
    sql`delete from split.payment_method where user_id = ${actor.userId}`,
  );
}

// Jaan owes Mari 15.00 after Mari pays 30.00 for both.
async function trip() {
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
  await saveEntry(db, mari, {
    groupId: id,
    kind: "expense",
    title: "Train",
    amount: 3000,
    day: "2026-12-01",
    payers: [{ personId: m, paid: 3000 }],
    split: {
      mode: "equal",
      parts: [m, j].map((personId) => ({ personId, value: 1 })),
    },
  });
  return { id, m, j, t };
}

describe("payment methods", () => {
  it("refuses a wrong IBAN with the reason", async () => {
    await expect(
      saveMethod(db, mari, {
        kind: "iban",
        value: "EE38 2200 2210 2014 5686",
        holder: "Mari Tamm",
      }),
    ).rejects.toThrow("This IBAN has a typo: its check digits do not match.");
  });

  it("makes the first method the default and logs every change", async () => {
    await clearMethods(mari);
    await saveMethod(db, mari, {
      kind: "iban",
      value: "ee38 2200 2210 2014 5685",
      holder: "Mari Tamm",
    });
    await saveMethod(db, mari, { kind: "revolut", value: "revolut.me/mari" });
    let mine = await getMine(db, mari);
    expect(mine.methods.map((item) => [item.kind, item.isDefault])).toEqual([
      ["iban", true],
      ["revolut", false],
    ]);
    expect(mine.methods[0]!.value).toBe(IBAN);

    const revolut = mine.methods[1]!;
    await setDefaultMethod(db, mari, revolut.id);
    await saveMethod(db, mari, {
      id: revolut.id,
      kind: "revolut",
      value: "@mari.t",
    });
    await removeMethod(db, mari, revolut.id);
    mine = await getMine(db, mari);
    expect(mine.methods.map((item) => [item.kind, item.isDefault])).toEqual([
      ["iban", true],
    ]);
    expect(mine.log.slice(0, 4).map((item) => item.text)).toEqual([
      "removed Revolut revolut.me/mari.t",
      "changed Revolut revolut.me/mari to Revolut revolut.me/mari.t",
      "made Revolut revolut.me/mari the default",
      "added Revolut revolut.me/mari",
    ]);
  });

  it("refuses the same method twice", async () => {
    await clearMethods(mari);
    await saveMethod(db, mari, { kind: "paypal", value: "maritamm" });
    await expect(
      saveMethod(db, mari, { kind: "paypal", value: "paypal.me/maritamm" }),
    ).rejects.toThrow(/already/);
  });

  it("does not let anyone change another person's method", async () => {
    await clearMethods(mari);
    await saveMethod(db, mari, { kind: "paypal", value: "maritamm" });
    const [method] = (await getMine(db, mari)).methods;
    await expect(removeMethod(db, jaan, method!.id)).rejects.toThrow(
      /not found/,
    );
    await expect(
      saveMethod(db, jaan, {
        id: method!.id,
        kind: "paypal",
        value: "jaan",
      }),
    ).rejects.toThrow(/not found/);
  });
});

describe("details in a group", () => {
  it("shows them in full only to people in a shared group", async () => {
    await clearMethods(mari);
    await saveMethod(db, mari, {
      kind: "iban",
      value: IBAN,
      holder: "Mari Tamm",
    });
    const g = await trip();
    const details = await detailsFor(db, jaan, g.id, g.m);
    expect(details.status).toBe("ready");
    expect(details.methods[0]).toMatchObject({
      kind: "iban",
      value: IBAN,
      holder: "Mari Tamm",
    });
    await expect(detailsFor(db, stranger, g.id, g.m)).rejects.toThrow(
      /not found/,
    );
    const data = await getGroup(db, jaan, g.id);
    expect(data.people.find((item) => item.id === g.m)?.payTo).toEqual([
      "EE38 •••• 5685",
    ]);
    expect(JSON.stringify(data)).not.toContain(IBAN);
  });

  it("shows only the method picked for a group", async () => {
    await clearMethods(mari);
    await saveMethod(db, mari, {
      kind: "iban",
      value: IBAN,
      holder: "Mari Tamm",
    });
    await saveMethod(db, mari, { kind: "revolut", value: "mari" });
    const g = await trip();
    expect((await detailsFor(db, jaan, g.id, g.m)).methods).toHaveLength(2);
    const revolut = (await getMine(db, mari)).methods.find(
      (item) => item.kind === "revolut",
    )!;
    await setGroupMethod(db, mari, g.id, revolut.id);
    const details = await detailsFor(db, jaan, g.id, g.m);
    expect(details.methods.map((item) => item.kind)).toEqual(["revolut"]);
    await expect(setGroupMethod(db, jaan, g.id, revolut.id)).rejects.toThrow(
      /not found/,
    );
  });

  it("tells guests and people without details apart", async () => {
    await clearMethods(jaan);
    const g = await trip();
    expect((await detailsFor(db, mari, g.id, g.t)).status).toBe("guest");
    expect((await detailsFor(db, mari, g.id, g.j)).status).toBe("none");
  });
});

describe("requests for details", () => {
  it("asks once a day and shows the request to the person asked", async () => {
    await clearMethods(mari);
    const g = await trip();
    expect(await requestDetails(db, jaan, g.id, g.m)).toEqual({ sent: true });
    expect(await requestDetails(db, jaan, g.id, g.m)).toEqual({ sent: false });
    const data = await getGroup(db, jaan, g.id);
    expect(data.people.find((item) => item.id === g.m)?.requested).toBe(true);
    const mine = await getMine(db, mari);
    expect(mine.requests.some((item) => item.groupId === g.id)).toBe(true);
    await expect(requestDetails(db, jaan, g.id, g.t)).rejects.toThrow(
      /no Soroi account/,
    );
    await expect(requestDetails(db, stranger, g.id, g.m)).rejects.toThrow(
      /not found/,
    );
  });
});

describe("confirming payments", () => {
  it("lets only the receiver confirm, and an edit to the amount clears it", async () => {
    const g = await trip();
    const payment = {
      groupId: g.id,
      kind: "payment" as const,
      title: "Jaan paid Mari",
      amount: 1500,
      day: "2026-12-02",
      payers: [{ personId: g.j, paid: 1500 }],
      split: {
        mode: "exact" as const,
        parts: [{ personId: g.m, value: 1500 }],
      },
    };
    const { id } = await saveEntry(db, jaan, payment);
    await expect(confirmPayment(db, jaan, id)).rejects.toThrow(
      /who got the money/,
    );
    await confirmPayment(db, mari, id);
    await confirmPayment(db, mari, id);
    const confirmed = (await getGroup(db, jaan, g.id)).entries.find(
      (item) => item.id === id,
    );
    expect(confirmed?.confirmedAt).toBeInstanceOf(Date);
    const log = await listActivity(db, mari, { groupId: g.id });
    expect(
      log.items.filter((item) => item.kind === "payment_confirmed"),
    ).toHaveLength(1);
    expect(log.items[0]?.text).toBe("confirmed getting €15.00 from Jaan");

    await saveEntry(db, jaan, { ...payment, entryId: id, day: "2026-12-03" });
    expect(
      (await getGroup(db, jaan, g.id)).entries.find((item) => item.id === id)
        ?.confirmedAt,
    ).toBeInstanceOf(Date);
    await saveEntry(db, jaan, {
      ...payment,
      entryId: id,
      amount: 1000,
      payers: [{ personId: g.j, paid: 1000 }],
      split: { mode: "exact", parts: [{ personId: g.m, value: 1000 }] },
    });
    expect(
      (await getGroup(db, jaan, g.id)).entries.find((item) => item.id === id)
        ?.confirmedAt,
    ).toBeNull();
  });
});
