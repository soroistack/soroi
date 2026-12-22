import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import type { Sender } from "~/features/members/server/test-people";
import { afterAll, beforeAll, expect, it } from "vitest";
import { handleSend } from "~/features/api/server/api";
import { sendDueEmails } from "~/features/emails/server/sender";
import { dropSender, makeSender } from "~/features/members/server/test-people";
import { isPrivateAddress, postJson } from "~/features/webhooks/server/deliver";
import {
  createWebhook,
  listWebhooks,
} from "~/features/webhooks/server/service";
import { runDueDeliveries } from "~/features/webhooks/server/worker";
import { db, pool } from "~/platform/db";

let shop: Sender;
const calls: { headers: IncomingHttpHeaders; body: string }[] = [];
let answer = 500;
const receiver = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk: Buffer) => (body += chunk.toString()));
  request.on("end", () => {
    calls.push({ headers: request.headers, body });
    response.writeHead(answer).end();
  });
});

beforeAll(async () => {
  shop = await makeSender();
  await new Promise<void>((done) => receiver.listen(0, "127.0.0.1", done));
});

afterAll(async () => {
  receiver.close();
  await dropSender(shop);
  await pool.end();
});

it("signs events, asks again after a failure and hides the secret from members", async () => {
  const { port } = receiver.address() as AddressInfo;
  const url = `http://127.0.0.1:${port}/hook`;
  await createWebhook(db, shop.owner, { url, events: ["sent"] });
  await handleSend(
    new Request("http://send.soroi.localhost:3255/api/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${shop.key}` },
      body: JSON.stringify({
        from: `orders@${shop.domainName}`,
        to: "kati@example.com",
        subject: "Order 1042",
        text: "Hi",
        tags: [{ name: "order", value: "1042" }],
      }),
    }),
  );
  await sendDueEmails(db);
  await runDueDeliveries(db);
  expect(calls).toHaveLength(1);

  answer = 200;
  await pool.query("update send.webhook_delivery set next_attempt_at = now()");
  await runDueDeliveries(db);
  expect(calls).toHaveLength(2);
  const { headers, body } = calls[1]!;
  expect(headers["svix-id"]).toBe(calls[0]!.headers["svix-id"]);
  expect(JSON.parse(body)).toMatchObject({
    type: "email.sent",
    data: { subject: "Order 1042", tags: { order: "1042" } },
  });

  const [hook] = await listWebhooks(db, shop.owner);
  const signed = `${headers["svix-id"]}.${headers["svix-timestamp"]}.${body}`;
  const expected = createHmac(
    "sha256",
    Buffer.from(hook!.secret!.replace("whsec_", ""), "base64"),
  )
    .update(signed)
    .digest("base64");
  expect(headers["svix-signature"]).toBe(`v1,${expected}`);
  expect(headers["webhook-signature"]).toBe(`v1,${expected}`);

  const member = { ...shop.owner, isAdmin: false };
  expect((await listWebhooks(db, member))[0]!.secret).toBeNull();
});

// One open call holds back the webhooks of every workspace.
it("gives up on a receiver whose answer never ends", async () => {
  const endless = createServer((_, response) => {
    response.writeHead(200);
    const drip = setInterval(() => response.write("x"), 100);
    response.on("close", () => clearInterval(drip));
  });
  await new Promise<void>((done) => endless.listen(0, "127.0.0.1", done));
  const { port } = endless.address() as AddressInfo;
  const result = await postJson(`http://127.0.0.1:${port}`, "{}", {}, 300);
  endless.close();
  expect(result.ok).toBe(false);
}, 2_000);

it("knows the addresses inside the server's own network", () => {
  for (const address of [
    "127.0.0.1",
    "10.1.2.3",
    "169.254.169.254",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "fd00::1",
  ])
    expect([address, isPrivateAddress(address)]).toEqual([address, true]);
  expect(isPrivateAddress("1.1.1.1")).toBe(false);
});
