import type { Sender } from "~/features/members/server/test-people";
import { signRelayToken } from "@soroi/mcp";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  handleConnect,
  handleConnectedDomains,
} from "~/features/connections/server/connect";
import { findKey } from "~/features/keys/server/service";
import { dropSender, makeSender } from "~/features/members/server/test-people";
import { listWebhooks } from "~/features/webhooks/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

let shop: Sender;

beforeAll(async () => {
  shop = await makeSender();
});

afterAll(async () => {
  await dropSender(shop);
  await pool.end();
});

function request(app: "send" | "newsletters", body?: unknown) {
  const token = signRelayToken(env.AUTH_SECRET, {
    app,
    userId: shop.owner.userId,
    workspaceId: shop.workspaceId,
    access: "write",
    connectionId: "soroi-newsletters",
    clientName: "Soroi Newsletters",
  });
  return new Request("http://send.soroi.localhost/api/connect", {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
}

const hook = {
  url: "http://newsletters.soroi.localhost/api/send/events/1",
  events: ["delivered", "bounced"],
};

it("connects an app for an admin, again and again with one webhook", async () => {
  const domains = await handleConnectedDomains(request("send"));
  expect(await domains.json()).toEqual({ domains: [shop.domainName] });
  await handleConnect(request("send", hook));
  const answer = await handleConnect(request("send", hook));
  const { key, webhookSecret } = (await answer.json()) as {
    key: string;
    webhookSecret: string;
  };
  expect((await findKey(db, key))?.access).toBe("full");
  const hooks = await listWebhooks(db, shop.owner);
  expect(hooks.map((item) => item.secret)).toEqual([webhookSecret]);
});

it("refuses a member and a token for another app", async () => {
  expect((await handleConnect(request("newsletters", hook))).status).toBe(401);
  await db.execute(
    sql`update auth.members set role = 'member' where user_id = ${shop.owner.userId}`,
  );
  expect((await handleConnect(request("send", hook))).status).toBe(401);
});
