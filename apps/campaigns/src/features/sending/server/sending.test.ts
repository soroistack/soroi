import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { once } from "node:events";
import type { FakeSend } from "~/features/sending/server/fake-send";
import type { Actor } from "~/platform/actor";
import { and, eq, sql } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { block } from "~/features/blocks/server/schema";
import { unsubscribe } from "~/features/blocks/server/service";
import { campaign, recipient } from "~/features/campaigns/server/schema";
import {
  createCampaign,
  getCampaign,
  moveCampaign,
  saveCampaign,
  scheduleCampaign,
  sendTest,
} from "~/features/campaigns/server/service";
import { importContacts } from "~/features/contacts/server/import";
import { contact } from "~/features/contacts/server/schema";
import {
  listContacts,
  removeContact,
} from "~/features/contacts/server/service";
import { startFakeSend } from "~/features/sending/server/fake-send";
import { handleSendEvent } from "~/features/sending/server/send-events";
import { runSending } from "~/features/sending/server/worker";
import { encrypt } from "~/features/settings/server/encryption";
import { sender } from "~/features/settings/server/schema";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const SECRET = `whsec_${Buffer.from("a secret of the test").toString("base64")}`;
let fake: FakeSend;
let actor: Actor;

beforeAll(async () => {
  fake = await startFakeSend();
  env.SEND_API_URL = fake.url;
});

beforeEach(async () => {
  actor = { userId: randomUUID(), workspaceId: randomUUID(), isAdmin: true };
  await db.insert(sender).values({
    workspaceId: actor.workspaceId,
    sendKey: encrypt("snd_test"),
    webhookSecret: encrypt(SECRET),
    fromName: "Kask & Tamm Coffee",
    fromAddress: "uudised@kaskjatamm.test",
    postalAddress: "Telliskivi 60, Tallinn",
  });
  fake.sent.length = 0;
  fake.posts = 0;
  fake.refuse = null;
  fake.holdQueue = false;
  fake.beforeAnswer = async () => true;
});

afterEach(async () => {
  for (const table of [campaign, contact, block, sender])
    await db.delete(table).where(eq(table.workspaceId, actor.workspaceId));
});

afterAll(async () => {
  fake.close();
  await pool.end();
});

const person = (n: number) => `person${n}@example.com`;

async function addPeople(count: number) {
  await importContacts(db, actor, {
    consentSource: "Shop counter",
    rows: Array.from({ length: count }, (_, n) => ({
      address: person(n),
      name: "",
      tags: [],
      consentAt: new Date("2026-03-01"),
    })),
  });
}

async function draft() {
  const { id } = await createCampaign(db, actor);
  await saveCampaign(db, actor, id, {
    subject: "New beans",
    previewText: "",
    parts: [{ id: "a", kind: "text", text: "Ethiopia Guji is back." }],
    tags: [],
  });
  return id;
}

async function startCampaign() {
  const id = await draft();
  await scheduleCampaign(db, actor, id, null);
  return id;
}

async function rowOf(campaignId: string, address: string) {
  const [row] = await db
    .select()
    .from(recipient)
    .where(
      and(eq(recipient.campaignId, campaignId), eq(recipient.address, address)),
    );
  return row!;
}

function sendEvent(
  data: Record<string, unknown>,
  type: string,
  secret = SECRET,
) {
  const body = JSON.stringify({ type, data });
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = createHmac(
    "sha256",
    Buffer.from(secret.replace("whsec_", ""), "base64"),
  )
    .update(`msg_1.${timestamp}.${body}`)
    .digest("base64");
  return handleSendEvent(
    new Request("http://campaigns.soroi.localhost/api/send/events", {
      method: "POST",
      body,
      headers: {
        "webhook-id": "msg_1",
        "webhook-timestamp": timestamp,
        "webhook-signature": `v1,${signature}`,
      },
    }),
    actor.workspaceId,
  );
}

// A minute passes, so the next worker may take what the dead one held.
const leasesRunOut = () =>
  db
    .update(recipient)
    .set({ leaseUntil: new Date(0) })
    .where(eq(recipient.workspaceId, actor.workspaceId));

describe("a send that is killed", () => {
  it("goes on after every kill, mails nobody twice, and leaves out who left", async () => {
    const PEOPLE = 90;
    const KILLS = 4;
    const killAt = [7, 31, 52, 70];
    const leaveAt = { 20: "unsubscribe", 45: "bounce" } as const;
    await addPeople(PEOPLE);
    const id = await startCampaign();
    const left: string[] = [];
    let worker: ReturnType<typeof startWorker> | null = null;
    let killed = 0;

    function startWorker() {
      return spawn(
        process.execPath,
        ["--import", "tsx", "src/features/sending/server/kill-test-worker.ts"],
        { env: { ...process.env, SEND_API_URL: fake.url }, stdio: "inherit" },
      );
    }

    // Takes one person who still waits off the list, while the worker is busy.
    async function somebodyLeaves(how: "unsubscribe" | "bounce") {
      const [row] = await db
        .select()
        .from(recipient)
        .where(
          and(eq(recipient.campaignId, id), eq(recipient.status, "waiting")),
        )
        .orderBy(sql`${recipient.id} desc`)
        .limit(1);
      left.push(row!.address);
      if (how === "unsubscribe") await unsubscribe(db, row!.id);
      else {
        const bounce = { type: "Permanent", message: "550 user unknown" };
        await sendEvent({ recipient: row!.address, bounce }, "email.bounced");
      }
    }

    // The worst moment: Send has the e-mail, and the worker dies before it hears so.
    fake.beforeAnswer = async (_to, isNew) => {
      const count = fake.sent.length;
      if (isNew && (count === 20 || count === 45))
        await somebodyLeaves(leaveAt[count]);
      if (!killAt.length || count < killAt[0]! || worker!.killed) return true;
      killAt.shift();
      worker!.kill("SIGKILL");
      return false;
    };

    for (;;) {
      worker = startWorker();
      const exited = once(worker, "exit").then(() => "dead" as const);
      const finished = vi
        .waitFor(
          async () => {
            const { status } = await getCampaign(db, actor, id);
            expect(status).toBe("sent");
          },
          { timeout: 30_000, interval: 50 },
        )
        .then(() => "finished" as const)
        .catch(() => "finished" as const);
      if ((await Promise.race([exited, finished])) === "finished") {
        worker.kill("SIGKILL");
        await exited;
        break;
      }
      killed++;
      const [open] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(recipient)
        .where(
          and(eq(recipient.campaignId, id), eq(recipient.status, "posting")),
        );
      expect(open!.count).toBeGreaterThan(0);
      await leasesRunOut();
    }

    expect(killed).toBe(KILLS);
    expect(left).toHaveLength(2);
    const everybody = Array.from({ length: PEOPLE }, (_, n) => person(n));
    expect([...fake.sent].sort()).toEqual(
      everybody.filter((address) => !left.includes(address)).sort(),
    );
    // Some calls were made twice. Soroi Send turned them into one e-mail.
    expect(fake.posts).toBeGreaterThan(fake.sent.length);
  }, 90_000);

  it("gives up on a mail when Send may have forgotten its key", async () => {
    await addPeople(1);
    const id = await startCampaign();
    fake.beforeAnswer = async () => {
      throw new Error("The line went dead.");
    };
    // The answer is lost, then the server stays off for a day.
    fake.refuse = { status: 502, message: "Bad gateway" };
    await runSending(db);
    await db.update(recipient).set({
      postedAt: new Date(Date.now() - 24 * 3_600_000),
      leaseUntil: new Date(0),
    });
    await db.update(campaign).set({ holdUntil: null });
    fake.refuse = null;
    await runSending(db);
    expect(fake.sent).toEqual([]);
    expect((await rowOf(id, person(0))).status).toBe("failed");
  });
});

describe("leaving", () => {
  it("takes the mail out of Send's queue, also when the answer of Send got lost", async () => {
    await addPeople(3);
    const id = await startCampaign();
    fake.holdQueue = true;
    await runSending(db);
    const inQueue = await rowOf(id, person(0));
    expect(inQueue.status).toBe("accepted");
    const unanswered = await rowOf(id, person(1));
    await db
      .update(recipient)
      .set({ status: "posting" })
      .where(eq(recipient.id, unanswered.id));

    // Another campaign of the same workspace carries the link they press.
    for (const row of [inQueue, unanswered]) {
      const other = await draft();
      const [link] = await db
        .insert(recipient)
        .values({
          campaignId: other,
          workspaceId: actor.workspaceId,
          address: row.address,
          status: "delivered",
        })
        .returning();
      expect(await unsubscribe(db, link!.id)).toBe(true);
    }
    fake.flush();
    expect(fake.sent).toEqual([person(2)]);
    expect((await rowOf(id, person(0))).status).toBe("skipped");
    expect((await rowOf(id, person(1))).status).toBe("skipped");
  });

  it("is for good: no import, no deleted contact brings anybody back", async () => {
    await addPeople(2);
    const id = await startCampaign();
    await runSending(db);
    await unsubscribe(db, (await rowOf(id, person(0))).id);
    const { contacts } = await listContacts(db, actor, { offset: 0 });
    const gone = contacts.find((row) => row.address === person(0))!;
    expect(gone.status).toBe("unsubscribed");
    await removeContact(db, actor, gone.id);
    await addPeople(2);

    fake.sent.length = 0;
    await startCampaign();
    await runSending(db);
    expect(fake.sent).toEqual([person(1)]);
    await expect(
      sendTest(db, actor, {
        id,
        to: person(0),
        ownAddress: "me@example.com",
      }),
    ).rejects.toThrow("gets no mail");
  });
});

describe("what Soroi Send says", () => {
  it("waits when Send is full and goes on by itself", async () => {
    await addPeople(2);
    const id = await startCampaign();
    fake.refuse = { status: 429, message: "200 a minute" };
    await runSending(db);
    expect(await getCampaign(db, actor, id)).toMatchObject({
      status: "sending",
      note: "200 a minute",
    });
    fake.refuse = null;
    await runSending(db);
    expect(fake.sent).toHaveLength(0);
    await db.update(campaign).set({ holdUntil: new Date(0) });
    await runSending(db);
    expect(fake.sent).toHaveLength(2);
    expect((await getCampaign(db, actor, id)).status).toBe("sent");
  });

  it("pauses when Send refuses, and loses nobody", async () => {
    await addPeople(2);
    const id = await startCampaign();
    fake.refuse = { status: 403, message: "The domain is not confirmed." };
    await runSending(db);
    expect((await getCampaign(db, actor, id)).status).toBe("paused");
    fake.refuse = null;
    await moveCampaign(db, actor, id, "resume");
    await runSending(db);
    expect(fake.sent).toHaveLength(2);
  });

  it("counts signed events, and a spam report hides behind nothing", async () => {
    await addPeople(1);
    const id = await startCampaign();
    await runSending(db);
    const row = await rowOf(id, person(0));
    const data = { recipient: row.address, tags: { recipient: row.id } };
    const forged = await sendEvent(data, "email.complained", "whsec_AAAA");
    expect(forged.status).toBe(401);
    for (const type of ["complained", "delivered"])
      expect((await sendEvent(data, `email.${type}`)).status).toBe(200);
    expect((await getCampaign(db, actor, id)).results).toMatchObject({
      total: 1,
      delivered: 1,
      complained: 1,
      underway: 0,
    });
    await expect(startCampaign()).rejects.toThrow("Nobody in this group");
  });
});
