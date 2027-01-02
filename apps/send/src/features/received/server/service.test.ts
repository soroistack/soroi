import type { Sender } from "~/features/members/server/test-people";
import type { ReceivedNotification } from "~/features/received/server/service";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { handleGetReceived } from "~/features/api/server/api";
import { createKey } from "~/features/keys/server/service";
import { dropSender, makeSender } from "~/features/members/server/test-people";
import { receivedEmail } from "~/features/received/server/schema";
import { receiveEmail } from "~/features/received/server/service";
import { webhook, webhookDelivery } from "~/features/webhooks/server/schema";
import { createWebhook } from "~/features/webhooks/server/service";
import { db, pool } from "~/platform/db";

let shop: Sender;
let other: Sender;

beforeAll(async () => {
  shop = await makeSender();
  other = await makeSender();
  for (const { owner } of [shop, other])
    await createWebhook(db, owner, {
      url: "https://example.com/hooks/send",
      events: ["received"],
    });
});

afterAll(async () => {
  await db
    .delete(receivedEmail)
    .where(eq(receivedEmail.workspaceId, shop.workspaceId));
  await dropSender(shop);
  await dropSender(other);
  await pool.end();
});

const raw = Buffer.from(
  [
    "From: =?UTF-8?Q?J=C3=BCri_Kask?= <juri@example.com>",
    "To: Help <help@shop.example>",
    "Subject: Where is my order?",
    "Message-ID: <order-1042@example.com>",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Order 1042, please.",
  ].join("\r\n"),
);

function notification(
  recipient: string,
  changes: { messageId?: string; virus?: string } = {},
): ReceivedNotification {
  return {
    notificationType: "Received",
    mail: { messageId: changes.messageId ?? "ses-1" },
    receipt: {
      recipients: [recipient],
      virusVerdict: { status: changes.virus ?? "PASS" },
      action: { type: "S3", objectKey: "ses-1" },
    },
  };
}

const queuedFor = (workspaceId: string) =>
  db
    .select({ payload: webhookDelivery.payload })
    .from(webhookDelivery)
    .innerJoin(webhook, eq(webhook.id, webhookDelivery.webhookId))
    .where(eq(webhook.workspaceId, workspaceId));

const read = async (id: string, key: string) => {
  const response = await handleGetReceived(
    new Request("http://send.soroi.localhost:3255/api/emails/receiving/x", {
      headers: { authorization: `Bearer ${key}` },
    }),
    id,
  );
  return { status: response.status, body: (await response.json()) as unknown };
};

it("gives an e-mail once, and only to the workspace that holds the domain", async () => {
  const readRaw = vi.fn(async () => raw);
  const address = `help+k7@inbox.${shop.domainName}`;
  const mail = notification(address);
  expect(await receiveEmail(db, mail, readRaw)).toBe("recorded");
  expect(await receiveEmail(db, mail, readRaw)).toBe("repeated");

  expect(await queuedFor(other.workspaceId)).toEqual([]);
  const queued = await queuedFor(shop.workspaceId);
  expect(queued).toHaveLength(1);
  const { type, data } = queued[0]!.payload as {
    type: string;
    data: { email_id: string };
  };
  expect(type).toBe("email.received");

  expect(await read(data.email_id, shop.key)).toMatchObject({
    status: 200,
    body: {
      from: '"Jüri Kask" <juri@example.com>',
      to: ["help@shop.example"],
      received_for: [address],
      subject: "Where is my order?",
      text: expect.stringContaining("Order 1042, please."),
      message_id: "<order-1042@example.com>",
    },
  });
  expect((await read(data.email_id, other.key)).status).toBe(404);
  const sendOnly = await createKey(db, shop.owner, {
    name: "Send only",
    access: "send",
  });
  expect((await read(data.email_id, sendOnly.key)).status).toBe(401);
});

it("keeps no e-mail with a virus or for a domain nobody holds", async () => {
  const readRaw = vi.fn(async () => raw);
  const infected = notification(`help@${shop.domainName}`, {
    messageId: "ses-2",
    virus: "FAIL",
  });
  expect(await receiveEmail(db, infected, readRaw)).toBe("ignored");
  for (const address of ["help@nobody.test", `help@not${shop.domainName}`])
    expect(await receiveEmail(db, notification(address), readRaw)).toBe(
      "unknown",
    );
  expect(readRaw).not.toHaveBeenCalled();
});
