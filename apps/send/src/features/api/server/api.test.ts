import { randomUUID } from "node:crypto";
import type { Sender } from "~/features/members/server/test-people";
import { eq, sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  handleBatch,
  handleCancel,
  handleCancelByKey,
  handleGet,
  handleSend,
} from "~/features/api/server/api";
import { email } from "~/features/emails/server/schema";
import { sendDueEmails } from "~/features/emails/server/sender";
import { getEmail } from "~/features/emails/server/service";
import { createKey, revokeKey } from "~/features/keys/server/service";
import { isPaused, sendingHealth } from "~/features/limits/server/pause";
import { LIMITS } from "~/features/limits/server/quota";
import { rateWindow } from "~/features/limits/server/schema";
import { dropSender, makeSender } from "~/features/members/server/test-people";
import { madeUpEvent } from "~/features/ses/server/made-up-event";
import { applySesEvent } from "~/features/ses/server/ses-events";
import { testOutbox } from "~/features/ses/server/ses-local";
import {
  addSuppression,
  listSuppressions,
  removeSuppression,
} from "~/features/suppressions/server/service";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { appRouter } from "~/platform/root-router";

let shop: Sender;
let other: Sender;

beforeAll(async () => {
  shop = await makeSender();
  other = await makeSender();
});

beforeEach(async () => {
  testOutbox.length = 0;
  await db.delete(rateWindow);
});

afterAll(async () => {
  await dropSender(shop);
  await dropSender(other);
  await pool.end();
});

function request(
  body: unknown,
  key: string = shop.key,
  headers: Record<string, string> = {},
) {
  return new Request("http://send.soroi.localhost:3255/api/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, ...headers },
    body: JSON.stringify(body),
  });
}

function mail(extra: Record<string, unknown> = {}) {
  return {
    from: `Kask Coffee <orders@${shop.domainName}>`,
    to: "kati@example.com",
    subject: "Order 1042 is on its way",
    html: "<p>Hi Kati!</p>",
    ...extra,
  };
}

async function send(...args: Parameters<typeof request>) {
  const response = await handleSend(request(...args));
  return {
    status: response.status,
    headers: response.headers,
    body: (await response.json()) as { id: string; name: string },
  };
}

async function sentMessageId(id: string) {
  await sendDueEmails(db);
  const [row] = await db.select().from(email).where(eq(email.id, id));
  return row!.sesMessageId!;
}

describe("sending", () => {
  it("queues an e-mail, sends it once and follows it to the inbox", async () => {
    const { status, body } = await send(
      mail({
        to: ["Kati Kask <kati@example.com>"],
        bcc: "archive@example.com",
        reply_to: "help@example.com",
        tags: [{ name: "order", value: "1042" }],
        attachments: [
          {
            filename: "invoice.txt",
            content: Buffer.from("12 €").toString("base64"),
          },
        ],
      }),
    );
    expect(status).toBe(200);
    const messageId = await sentMessageId(body.id);
    await sendDueEmails(db);

    expect(testOutbox).toHaveLength(1);
    const raw = testOutbox[0]!.raw.toString();
    expect(testOutbox[0]!.recipients).toEqual([
      "kati@example.com",
      "archive@example.com",
    ]);
    expect(raw).toContain("To: Kati Kask <kati@example.com>");
    expect(raw).toContain("Reply-To: help@example.com");
    expect(raw).toContain("filename=invoice.txt");
    expect(raw).not.toContain("archive@example.com");

    await applySesEvent(
      db,
      madeUpEvent("delivery", {
        emailId: body.id,
        messageId,
        recipient: "kati@example.com",
      }),
    );
    const answer = await handleGet(request(null), body.id);
    expect(await answer.json()).toMatchObject({
      object: "email",
      last_event: "delivered",
      text: "Hi Kati!",
    });
  });

  it("refuses a domain the workspace did not confirm", async () => {
    for (const from of [
      `orders@${other.domainName}`,
      `orders@mail.${shop.domainName}`,
      "orders@soroi.dev",
    ]) {
      const { status, body } = await send(mail({ from }));
      expect([from, status, body.name]).toEqual([
        from,
        403,
        "validation_error",
      ]);
    }
  });

  it("refuses broken input and headers that could hide bounces", async () => {
    for (const bad of [
      { to: "a@example.com, b@example.com" },
      { to: [] },
      { subject: "Hi\r\nBcc: x@example.com" },
      { headers: { "X-SES-CONFIGURATION-SET": "other" } },
      { headers: { "X-Note": "a\r\nBcc: x@example.com" } },
      { attachments: [{ filename: "a", path: "/etc/passwd" }] },
      { template: { id: "x" } },
      { text: "Hi\0" },
      { headers: { "X-Note": "👍".slice(0, 1) } },
      { html: undefined },
    ]) {
      const { status } = await send(mail(bad));
      expect([bad, status]).toEqual([bad, 422]);
    }
  });

  it("refuses unknown, revoked and send-only keys", async () => {
    expect((await send(mail(), "snd_wrong")).status).toBe(401);
    const limited = await createKey(db, shop.owner, {
      name: "Only sends",
      access: "send",
    });
    const { status, body } = await send(mail(), limited.key);
    expect(status).toBe(200);
    const read = await handleGet(request(null, limited.key), body.id);
    expect(read.status).toBe(401);
    const theirs = await handleGet(request(null, other.key), body.id);
    expect(theirs.status).toBe(404);

    // This one is between two tries, so revoking does not cancel it.
    const retried = await send(mail(), limited.key);
    await db
      .update(email)
      .set({ status: "sending", nextAttemptAt: new Date(0) })
      .where(eq(email.id, retried.body.id));

    await revokeKey(db, shop.owner, limited.id);
    expect((await send(mail(), limited.key)).status).toBe(401);
    await sendDueEmails(db);
    expect(testOutbox).toHaveLength(0);
  });

  it("sends once for one idempotency key, also at the same moment", async () => {
    const headers = { "idempotency-key": randomUUID() };
    const answers = await Promise.all(
      [1, 2, 3].map(() => send(mail(), shop.key, headers)),
    );
    expect(new Set(answers.map((item) => item.body.id)).size).toBe(1);
    const changed = await send(mail({ subject: "Other" }), shop.key, headers);
    expect(changed.status).toBe(409);
    await sendDueEmails(db);
    expect(testOutbox).toHaveLength(1);
  });

  it("never repeats a send-once e-mail that a restart cut off", async () => {
    const cutOff = async (sendOnce: boolean) => {
      const { body } = await send(mail({ send_once: sendOnce }));
      await db
        .update(email)
        .set({ status: "sending", attempts: 1, nextAttemptAt: new Date(0) })
        .where(eq(email.id, body.id));
      return body.id;
    };
    const newsletter = await cutOff(true);
    const receipt = await cutOff(false);
    await sendDueEmails(db);
    expect(testOutbox.map((item) => item.emailId)).toEqual([receipt]);
    expect((await getEmail(db, shop.owner, newsletter)).status).toBe("failed");
  });

  it("cancels by idempotency key, also before the send arrives", async () => {
    const cancel = async (key: string, token = shop.key) => {
      const headers = { "idempotency-key": key };
      const answer = await handleCancelByKey(request(null, token, headers));
      return answer.json();
    };
    const [waiting, late, gone] = [randomUUID(), randomUUID(), randomUUID()];
    await send(mail(), shop.key, { "idempotency-key": waiting });
    expect(await cancel(waiting, other.key)).toEqual({ canceled: true });
    expect(await cancel(waiting)).toEqual({ canceled: true });
    expect(await cancel(waiting)).toEqual({ canceled: true });

    expect(await cancel(late)).toEqual({ canceled: true });
    const refused = await send(mail(), shop.key, { "idempotency-key": late });
    expect(refused.status).toBe(409);
    await sendDueEmails(db);
    expect(testOutbox).toHaveLength(0);

    await send(mail(), shop.key, { "idempotency-key": gone });
    await sendDueEmails(db);
    expect(await cancel(gone)).toEqual({ canceled: false });
  });

  it("limits a key and gives the count of a refused call back", async () => {
    const people = (count: number) =>
      Array.from({ length: count }, (_, n) => `p${n}@example.com`);
    const full = Math.floor(LIMITS.key.minute / 50);
    for (let n = 0; n < full - 1; n++) await send(mail({ to: people(50) }));
    await send(mail({ to: people(49) }));
    const refused = await send(mail({ to: people(2) }));
    expect(refused.status).toBe(429);
    expect(refused.body.name).toBe("rate_limit_exceeded");
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await send(mail())).status).toBe(200);
    expect((await send(mail())).status).toBe(429);
    await db.delete(email).where(eq(email.workspaceId, shop.workspaceId));
  });

  it("takes a whole batch or nothing", async () => {
    const good = await handleBatch(request([mail(), mail()]));
    expect(((await good.json()) as { data: unknown[] }).data).toHaveLength(2);
    const bad = await handleBatch(
      request([mail(), mail({ from: "x@soroi.dev" })]),
    );
    expect(bad.status).toBe(403);
    await sendDueEmails(db);
    expect(testOutbox).toHaveLength(2);
  });

  it("holds a scheduled e-mail and can cancel it", async () => {
    const { body } = await send(
      mail({ scheduled_at: new Date(Date.now() + 3_600_000).toISOString() }),
    );
    await sendDueEmails(db);
    expect(testOutbox).toHaveLength(0);
    expect((await handleCancel(request(null), body.id)).status).toBe(200);
    expect((await handleCancel(request(null), body.id)).status).toBe(422);
  });
});

describe("a workspace deleted in Account", () => {
  it("can send nothing more, also what waits already", async () => {
    const gone = await makeSender();
    const from = `Shop <shop@${gone.domainName}>`;
    const waiting = await send(mail({ from }), gone.key);
    expect(waiting.status).toBe(200);
    await db.execute(
      sql`delete from auth.workspaces where id = ${gone.workspaceId}`,
    );

    await sendDueEmails(db);
    expect(testOutbox).toHaveLength(0);
    expect((await send(mail({ from }), gone.key)).status).toBe(401);
    await dropSender(gone);
  });
});

it("sends a test to the e-mail the person picked for this workspace", async () => {
  const picked = `work-${shop.owner.userId}@soroi.test`;
  await db.execute(
    sql`update auth.members set email = ${picked} where user_id = ${shop.owner.userId}`,
  );
  vi.spyOn(auth, "user").mockResolvedValue({
    id: shop.owner.userId,
    email: "private@soroi.test",
  } as never);
  vi.spyOn(auth.workspaces, "current").mockResolvedValue({
    workspace: { id: shop.workspaceId },
    role: "owner",
  } as never);
  const api = appRouter.createCaller({ db, headers: new Headers() });
  const [domain] = await api.domains.list();
  await api.emails.sendTest({ domainId: domain!.id });
  await sendDueEmails(db);
  expect(testOutbox[0]!.recipients).toEqual([picked]);
});

describe("bounces and complaints", () => {
  async function sendAndReport(
    kind: "bounce" | "soft-bounce" | "complaint",
    recipient: string,
  ) {
    const { body } = await send(mail({ to: recipient }));
    const messageId = await sentMessageId(body.id);
    const event = madeUpEvent(kind, { emailId: body.id, messageId, recipient });
    return { id: body.id, messageId, outcome: await applySesEvent(db, event) };
  }

  it("never mails a bounced or complained address again", async () => {
    await sendAndReport("bounce", "Gone@example.com");
    await sendAndReport("complaint", "angry@example.com");
    testOutbox.length = 0;

    const mixed = await send(
      mail({ to: ["gone@Example.com", "kati@example.com"] }),
    );
    const alone = await send(mail({ to: "angry@example.com" }));
    await sendDueEmails(db);
    expect(testOutbox.map((item) => item.recipients)).toEqual([
      ["kati@example.com"],
    ]);
    expect((await getEmail(db, shop.owner, mixed.body.id)).status).toBe("sent");
    expect((await getEmail(db, shop.owner, alone.body.id)).status).toBe(
      "suppressed",
    );
    for (const row of await listSuppressions(db, shop.owner))
      await expect(removeSuppression(db, shop.owner, row.id)).rejects.toThrow();
  });

  it("keeps a full mailbox off the list until it bounces for good", async () => {
    const recipient = "full@example.com";
    const { id, messageId } = await sendAndReport("soft-bounce", recipient);
    expect((await getEmail(db, shop.owner, id)).status).toBe("bounced");
    expect(await listSuppressions(db, shop.owner, "full@")).toHaveLength(0);

    const about = { emailId: id, messageId, recipient };
    expect(await applySesEvent(db, madeUpEvent("bounce", about))).toBe(
      "recorded",
    );
    expect(await applySesEvent(db, madeUpEvent("soft-bounce", about))).toBe(
      "repeated",
    );
    expect(await listSuppressions(db, shop.owner, "full@")).toHaveLength(1);
  });

  it("blocks an address added while the e-mail waits, and only in its workspace", async () => {
    const { body } = await send(mail({ to: "stop@example.com" }));
    await addSuppression(db, shop.owner, "stop@example.com");
    await send(
      {
        ...mail({ to: "stop@example.com" }),
        from: `x@${other.domainName}`,
      },
      other.key,
    );
    await sendDueEmails(db);
    expect((await getEmail(db, shop.owner, body.id)).status).toBe("suppressed");
    expect(testOutbox).toHaveLength(1);
  });

  it("ignores events about unknown e-mails, other people and repeats", async () => {
    const recipient = "once@example.com";
    const { id, messageId } = await sendAndReport("bounce", recipient);
    const about = { emailId: id, messageId, recipient };
    expect(await applySesEvent(db, madeUpEvent("bounce", about))).toBe(
      "repeated",
    );
    const stranger = { ...about, recipient: "victim@example.com" };
    expect(await applySesEvent(db, madeUpEvent("bounce", stranger))).toBe(
      "ignored",
    );
    const wrongId = { ...about, messageId: "somebody-else" };
    expect(await applySesEvent(db, madeUpEvent("complaint", wrongId))).toBe(
      "unknown",
    );
    expect(await listSuppressions(db, shop.owner, "victim@")).toHaveLength(0);
  });

  it("pauses only the domain whose e-mails bounce too often, also in one e-mail", async () => {
    expect((await sendingHealth(db, other.workspaceId)).paused).toEqual([]);
    const to = Array.from({ length: 10 }, (_, n) => `gone${n}@example.com`);
    const { body } = await send(
      mail({ from: `x@${other.domainName}`, to }),
      other.key,
    );
    const messageId = await sentMessageId(body.id);
    for (const recipient of to) {
      await applySesEvent(
        db,
        madeUpEvent("bounce", { emailId: body.id, messageId, recipient }),
      );
    }
    const refused = await send(
      mail({ from: `x@${other.domainName}` }),
      other.key,
    );
    expect(refused.body.name).toBe("sending_paused");
    const { paused } = await sendingHealth(db, other.workspaceId);
    expect(paused.map((item) => item.domain)).toEqual([other.domainName]);
    expect(await isPaused(db, other.workspaceId, "another.example")).toBe(
      false,
    );
    expect((await send(mail())).status).toBe(200);
  });
});
