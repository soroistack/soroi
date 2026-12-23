import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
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
  connectLoginAccount,
  loginAccounts,
} from "~/features/channels/server/login";
import {
  disconnectChannel,
  listChannels,
} from "~/features/channels/server/service";
import { encryptText } from "~/features/channels/server/token-cipher";
import {
  confirmWebhook,
  handleMetaWebhook,
} from "~/features/channels/server/webhook";
import { connectWhatsApp } from "~/features/channels/server/whatsapp-signup";
import {
  getConversation,
  listConversations,
  replyToConversation,
  updateConversation,
} from "~/features/conversations/server/service";
import { testOutbox } from "~/features/email/server/mailer";
import { ensureInbox } from "~/features/inbox/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

import {
  CUSTOMERS,
  PAGES,
  PHONE,
  WABA_ID,
} from "../../../../scripts/fake-meta/accounts";
import {
  startFakeMeta,
  type FakeMeta,
} from "../../../../scripts/fake-meta/server";

const WEBHOOK = `${env.BASE_URL}/api/meta/webhook`;
const mari: Actor = {
  userId: randomUUID(),
  workspaceId: randomUUID(),
  isAdmin: true,
};
const other: Actor = {
  userId: randomUUID(),
  workspaceId: randomUUID(),
  isAdmin: true,
};
const liis = "25401177823094";
const toomas = "25401190015526";
const ene = "25401203377418";
const blockedCustomer = CUSTOMERS.find(
  (item) => item.kind === "whatsapp" && item.blocked,
)!;
let meta: FakeMeta;

const deliver = async (body: string, headers: Record<string, string>) =>
  (
    await handleMetaWebhook(
      new Request(WEBHOOK, { method: "POST", headers, body }),
    )
  ).status;

/** The cookie that the Facebook login leaves for the settings page. */
function loginHeaders(actor: Actor, kind: string) {
  const token = `fake-user-${randomUUID()}`;
  meta.state.tokens[token] = { kind: "user" };
  const login = {
    kind,
    userId: actor.userId,
    workspaceId: actor.workspaceId,
    until: Date.now() + 60_000,
    token,
  };
  return new Headers({
    cookie: `support_meta_login=${encodeURIComponent(encryptText(JSON.stringify(login)))}`,
  });
}

const connect = (actor: Actor, kind: string, externalId: string) =>
  connectLoginAccount(db, loginHeaders(actor, kind), actor, externalId);

/** The customer's newest conversation. Their name comes a moment after the message. */
async function chatOf(name: string) {
  const row = await vi.waitFor(async () => {
    const rows = await listConversations(db, mari, { status: "all" });
    const own = rows.filter((item) => item.customerName === name);
    expect(own).not.toEqual([]);
    return own.sort((a, b) => b.number - a.number)[0]!;
  });
  return getConversation(db, mari, row.number);
}

beforeAll(async () => {
  meta = await startFakeMeta({
    url: env.META_FAKE_URL!,
    appId: env.META_APP_ID!,
    appSecret: env.META_APP_SECRET!,
    deliver,
  });
  for (const who of [mari, other]) {
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${who.workspaceId}, 'Channels')`,
    );
    await ensureInbox(db, who.workspaceId, "team@acme.test");
  }
});

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterAll(async () => {
  for (const who of [mari, other]) {
    await db.execute(
      sql`delete from support.inbox where workspace_id = ${who.workspaceId}`,
    );
    await db.execute(
      sql`delete from auth.workspaces where id = ${who.workspaceId}`,
    );
  }
  await meta.stop();
  await pool.end();
});

describe("webhook address", () => {
  it("answers Meta's setup call only with the right token", async () => {
    const call = (token: string) =>
      confirmWebhook(
        new Request(
          `${WEBHOOK}?hub.mode=subscribe&hub.challenge=4711&hub.verify_token=${token}`,
        ),
      );
    expect(await call(env.META_WEBHOOK_VERIFY_TOKEN!).text()).toBe("4711");
    expect(call("wrong").status).toBe(403);
  });

  it("refuses a body that Meta did not sign", async () => {
    expect(
      await deliver('{"object":"page","entry":[]}', {
        "x-hub-signature-256": `sha256=${"0".repeat(64)}`,
      }),
    ).toBe(401);
    expect(await deliver('{"object":"page","entry":[]}', {})).toBe(401);
  });
});

describe("Messenger", () => {
  const page = PAGES[0]!;

  it("connects a Page and keeps its token encrypted", async () => {
    const accounts = await loginAccounts(loginHeaders(mari, "messenger"), mari);
    expect(accounts.map((item) => item.name)).toEqual(
      PAGES.map((item) => item.name),
    );
    await connect(mari, "messenger", page.id);
    const { rows } = await db.execute<{ token_encrypted: string }>(
      sql`select token_encrypted from support.channel where workspace_id = ${mari.workspaceId}`,
    );
    expect(rows[0]!.token_encrypted).toMatch(/^v1:/);
    expect(rows[0]!.token_encrypted).not.toContain("fake-page");
    expect(meta.state.subscribed).toContain(page.id);
  });

  it("gives a Page to one workspace only", async () => {
    await expect(connect(other, "messenger", page.id)).rejects.toThrow(
      /another Soroi workspace/,
    );
    expect(await listChannels(db, other.workspaceId)).toEqual([]);
  });

  it("ignores a login of another person or workspace", async () => {
    await expect(
      loginAccounts(loginHeaders(mari, "messenger"), other),
    ).rejects.toThrow(/login is over/);
  });

  it("files a message once, with the customer's name", async () => {
    testOutbox.length = 0;
    const text = "Tere! Kas teil on Guji ube müügil? ☕";
    const sent = await meta.write({
      kind: "messenger",
      customerId: liis,
      text,
      times: 3,
    });
    expect(sent.statuses).toEqual([200, 200, 200]);
    await vi.waitFor(() => expect(testOutbox).toHaveLength(1));
    expect(testOutbox[0]!.text).toContain("Liis Rebane asked");
    const { conversation, messages } = await chatOf("Liis Rebane");
    expect(conversation).toMatchObject({
      subject: text,
      customerName: "Liis Rebane",
      waiting: true,
    });
    expect(messages.map((item) => item.body)).toEqual([text]);
  });

  it("keeps a photo in the same conversation, behind Support's own address", async () => {
    await meta.write({ kind: "messenger", customerId: liis, photo: true });
    const { conversation, messages } = await chatOf("Liis Rebane");
    expect(conversation.preview).toBe("Photo");
    expect(messages).toHaveLength(2);
    expect(messages[1]!.attachments[0]).toMatchObject({
      type: "image",
      url: `/api/channels/media/${messages[1]!.id}/0`,
    });
  });

  it("takes a text that Postgres cannot store as it is", async () => {
    const nul = String.fromCharCode(0);
    const half = String.fromCharCode(0xd83d);
    const { statuses } = await meta.write({
      kind: "messenger",
      customerId: liis,
      text: `Odd${nul} text ${half}`,
    });
    expect(statuses).toEqual([200]);
    expect((await chatOf("Liis Rebane")).messages.at(-1)!.body).toMatch(
      /^Odd text/,
    );
  });

  it("sends the answer to the customer", async () => {
    const { conversation } = await chatOf("Liis Rebane");
    await replyToConversation(db, mari, {
      number: conversation.number,
      body: "Jah, on.",
      close: true,
    });
    expect(meta.thread("messenger", liis).at(-1)).toMatchObject({
      from: "business",
      text: "Jah, on.",
    });
  });

  it("starts a new conversation after a closed one, and reopens the time in both", async () => {
    const closed = await chatOf("Liis Rebane");
    await meta.write({ kind: "messenger", customerId: liis, text: "Aitäh!" });
    const fresh = await chatOf("Liis Rebane");
    expect(fresh.conversation.number).not.toBe(closed.conversation.number);
    expect(fresh.conversation.customerName).toBe("Liis Rebane");
    const again = await getConversation(db, mari, closed.conversation.number);
    expect(again.conversation.replyWindow).toEqual(
      fresh.conversation.replyWindow,
    );
  });

  it("keeps the time to answer when an older message comes late", async () => {
    const { conversation } = await chatOf("Liis Rebane");
    const { number, replyWindow } = conversation;
    await updateConversation(db, mari, { number, status: "closed" });
    await meta.write({
      kind: "messenger",
      customerId: liis,
      text: "Sent long ago",
      minutesAgo: 8 * 24 * 60,
    });
    const late = await chatOf("Liis Rebane");
    expect(late.conversation.number).not.toBe(number);
    expect(late.conversation.replyWindow).toEqual(replyWindow);
  });

  it("lets only a person answer after 24 hours, and nobody after 7 days", async () => {
    const write = (minutesAgo: number) =>
      meta.write({
        kind: "messenger",
        customerId: toomas,
        text: "Hi",
        minutesAgo,
      });
    await write(8 * 24 * 60);
    const { conversation, messages } = await chatOf("Toomas Lepik");
    const answer = (via?: string) =>
      replyToConversation(db, mari, {
        number: conversation.number,
        body: "Hello",
        via,
      });
    await expect(answer()).rejects.toThrow(/time to answer .* is over/);
    expect(messages).toHaveLength(1);
    await write(2 * 24 * 60);
    await expect(answer("Claude Code")).rejects.toThrow(/only a person/);
    await answer();
    expect(meta.thread("messenger", toomas).at(-1)).toMatchObject({
      tag: "HUMAN_AGENT",
    });
  });

  it("does not save an answer that Meta refuses", async () => {
    await meta.write({ kind: "messenger", customerId: ene, text: "Hello?" });
    const rows = await listConversations(db, mari, { query: "Hello?" });
    const number = rows[0]!.number;
    await expect(
      replyToConversation(db, mari, { number, body: "Hi" }),
    ).rejects.toThrow(/cannot get messages/);
    await expect(
      replyToConversation(db, mari, { number, body: "x".repeat(2001) }),
    ).rejects.toThrow(/2000 characters/);
    expect((await getConversation(db, mari, number)).messages).toHaveLength(1);
  });

  it("asks for a new connect when the access ends, and goes on after it", async () => {
    const { conversation } = await chatOf("Toomas Lepik");
    const { number } = conversation;
    await updateConversation(db, mari, { number, status: "open" });
    await meta.write({
      kind: "messenger",
      customerId: toomas,
      text: "Still there?",
    });
    meta.endAccess();
    await expect(
      replyToConversation(db, mari, { number, body: "Yes" }),
    ).rejects.toThrow(/lost its access/);
    const [broken] = await listChannels(db, mari.workspaceId);
    expect(broken!.problem).toMatch(/Connect it again/);
    await connect(mari, "messenger", page.id);
    expect(await listChannels(db, mari.workspaceId)).toMatchObject([
      { id: broken!.id, problem: null },
    ]);
  });

  it("stops after a disconnect and frees the Page", async () => {
    const [row] = await listChannels(db, mari.workspaceId);
    await expect(disconnectChannel(db, other, row!.id)).rejects.toThrow(
      /no such channel/,
    );
    await disconnectChannel(db, mari, row!.id);
    expect(meta.state.subscribed).toEqual([]);
    const { conversation } = await chatOf("Toomas Lepik");
    await expect(
      replyToConversation(db, mari, {
        number: conversation.number,
        body: "Hi",
      }),
    ).rejects.toThrow(/not connected any more/);
    await connect(other, "messenger", page.id);
    await expect(connect(mari, "messenger", page.id)).rejects.toThrow(
      /another Soroi workspace/,
    );
  });
});

describe("Instagram", () => {
  const page = PAGES[0]!;
  const instagram = page.instagram!;
  const hanna = "1784630071925513";

  it("connects only Pages with an Instagram account, and guards the Page across both", async () => {
    const accounts = await loginAccounts(loginHeaders(mari, "instagram"), mari);
    expect(accounts).toEqual([
      {
        externalId: instagram.id,
        name: instagram.name,
        handle: `@${instagram.username}`,
      },
    ]);
    // The other workspace has this Page on Messenger.
    await expect(connect(mari, "instagram", instagram.id)).rejects.toThrow(
      /another Soroi workspace/,
    );
    const [taken] = await listChannels(db, other.workspaceId);
    await disconnectChannel(db, other, taken!.id);
    await connect(mari, "instagram", instagram.id);
  });

  it("guards the account also when it moves to another Page", async () => {
    const second = PAGES[1]!;
    page.instagram = null;
    second.instagram = instagram;
    try {
      await expect(connect(other, "instagram", instagram.id)).rejects.toThrow(
        /another Soroi workspace/,
      );
    } finally {
      page.instagram = instagram;
      second.instagram = null;
    }
  });

  it("keeps the events of a Page that connects while the last disconnect still runs", async () => {
    const realFetch = globalThis.fetch;
    const slow = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        if (init?.method === "DELETE")
          await new Promise((resolve) => setTimeout(resolve, 300));
        return realFetch(input, init);
      });
    const [own] = await listChannels(db, mari.workspaceId);
    const leaving = disconnectChannel(db, mari, own!.id);
    await vi.waitFor(() => expect(slow).toHaveBeenCalled());
    await connect(mari, "instagram", instagram.id);
    await leaving;
    slow.mockRestore();
    expect(meta.state.subscribed).toContain(page.id);
    expect(await listChannels(db, mari.workspaceId)).toHaveLength(1);
  });

  it("carries a chat both ways and clears a message that the customer took back", async () => {
    const { id } = await meta.write({
      kind: "instagram",
      customerId: hanna,
      text: "Is this still in stock?",
    });
    const { conversation } = await chatOf("Hanna Vaher");
    expect(conversation).toMatchObject({
      channel: "instagram",
      customerHandle: "@hanna.brews",
    });
    const answer = (body: string) =>
      replyToConversation(db, mari, { number: conversation.number, body });
    await answer("It is.");
    expect(meta.thread("instagram", hanna).at(-1)!.text).toBe("It is.");
    await expect(answer("õ".repeat(501))).rejects.toThrow(/two parts/);

    await meta.unsend("instagram", hanna, id);
    const after = await chatOf("Hanna Vaher");
    expect(after.messages[0]).toMatchObject({
      body: "",
      deletedAt: expect.any(Date),
    });
    expect(JSON.stringify(after)).not.toContain("in stock");
  });

  it("never shows a message that the customer took back before it came", async () => {
    const id = `m-${randomUUID()}`;
    await meta.unsend("instagram", hanna, id);
    await meta.post(
      meta.pageEvent("instagram", {
        sender: { id: hanna },
        recipient: { id: instagram.id },
        timestamp: Date.now(),
        message: { mid: id, text: "Wrong chat, sorry" },
      }),
    );
    expect(JSON.stringify(await chatOf("Hanna Vaher"))).not.toContain(
      "Wrong chat",
    );
  });

  it("says in plain words why Meta refused", async () => {
    const { conversation } = await chatOf("Hanna Vaher");
    const refused = async (code: number, subcode?: number) => {
      meta.refuseNext(code, subcode);
      const error: unknown = await replyToConversation(db, mari, {
        number: conversation.number,
        body: "Hi",
      }).catch((reason: unknown) => reason);
      return (error as Error).message;
    };
    for (const code of [4, 17, 32, 613, 80002, 80006, 80007])
      expect(await refused(code)).toMatch(/Too many messages/);
    expect(await refused(10, 2534022)).toMatch(/time to answer .* is over/);
  });

  it("leaves out the answers that Instagram sends back", async () => {
    const before = await chatOf("Hanna Vaher");
    await meta.post(
      meta.pageEvent("instagram", {
        sender: { id: instagram.id },
        recipient: { id: hanna },
        timestamp: Date.now(),
        message: { mid: "echo-1", text: "It is.", is_echo: true },
      }),
    );
    expect((await chatOf("Hanna Vaher")).messages).toEqual(before.messages);
  });
});

describe("WhatsApp", () => {
  const anu = "EE.13491208655302741918";
  const karl = "EE.20817734410956623471";
  const signup = (pin = "424242") => ({
    code: meta.loginCode(null),
    wabaId: WABA_ID,
    phoneNumberId: PHONE.id,
    pin,
  });

  it("connects a number that the signup gave, for one workspace", async () => {
    await expect(
      connectWhatsApp(db, mari, { ...signup(), phoneNumberId: "999" }),
    ).rejects.toThrow(/did not give Soroi this number/);
    expect(meta.state.pin).toBeNull();
    await connectWhatsApp(db, mari, signup());
    expect(meta.state.subscribed).toContain(WABA_ID);
    await expect(connectWhatsApp(db, other, signup())).rejects.toThrow(
      /another Soroi workspace/,
    );
    await expect(connectWhatsApp(db, mari, signup("111111"))).rejects.toThrow(
      /another PIN/,
    );
  });

  it("carries a chat both ways, also with a customer who hides the number", async () => {
    for (const [id, name, handle] of [
      [anu, "Anu Mets", "+37255500177"],
      [karl, "Karl Oja", "@karloja"],
    ] as const) {
      const write = (text: string) =>
        meta.write({ kind: "whatsapp", customerId: id, text, times: 2 });
      await write("One");
      await write("Two");
      const { conversation, messages } = await chatOf(name);
      expect(conversation.customerHandle).toBe(handle);
      expect(messages.map((item) => item.body)).toEqual(["One", "Two"]);
      await replyToConversation(db, mari, {
        number: conversation.number,
        body: "Three",
      });
      expect(meta.thread("whatsapp", id).at(-1)!.text).toBe("Three");
    }
  });

  it("closes after 24 hours for people too", async () => {
    await meta.write({
      kind: "whatsapp",
      customerId: blockedCustomer.id,
      text: "Hi",
      minutesAgo: 25 * 60,
    });
    const { conversation } = await chatOf(blockedCustomer.name);
    await expect(
      replyToConversation(db, mari, {
        number: conversation.number,
        body: "Hi",
      }),
    ).rejects.toThrow(/time to answer on WhatsApp is over/);
  });

  it("shows an answer that WhatsApp took but did not deliver", async () => {
    await meta.write({
      kind: "whatsapp",
      customerId: blockedCustomer.id,
      text: "Hello again",
    });
    const { conversation } = await chatOf(blockedCustomer.name);
    await replyToConversation(db, mari, {
      number: conversation.number,
      body: "Hi",
    });
    await vi.waitFor(
      async () => {
        const after = await chatOf(blockedCustomer.name);
        expect(after.messages.at(-1)!.sendError).toMatch(/cannot reach/);
        expect(after.conversation.waiting).toBe(true);
      },
      { timeout: 3000 },
    );
  });

  it("leaves a closed conversation closed when WhatsApp reports the same failure again", async () => {
    const { conversation, messages } = await chatOf(blockedCustomer.name);
    await updateConversation(db, mari, {
      number: conversation.number,
      status: "closed",
    });
    const { rows } = await db.execute<{ external_id: string }>(
      sql`select external_id from support.message where id = ${messages.at(-1)!.id}`,
    );
    await meta.post(
      meta.whatsAppEvent({
        statuses: [
          {
            id: rows[0]!.external_id,
            status: "failed",
            errors: [{ code: 131026, title: "Message undeliverable" }],
          },
        ],
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await chatOf(blockedCustomer.name)).conversation.status).toBe(
      "closed",
    );
  });

  it("gives each customer of one event their own name", async () => {
    const event = (id: string, name: string, username: string) => ({
      contact: { profile: { name, username }, user_id: id },
      message: {
        from_user_id: id,
        id: `wamid-${username}`,
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: "text",
        text: { body: `I am ${name}` },
      },
    });
    const events = [
      event("EE.881", "Piret Kuusk", "piretk"),
      event("EE.882", "Rein Saar", "reinsaar"),
    ];
    await meta.post(
      meta.whatsAppEvent({
        contacts: events.map((item) => item.contact),
        messages: events.map((item) => item.message),
      }),
    );
    const rows = await listConversations(db, mari, { query: "I am" });
    expect(
      rows.map((row) => [row.subject, row.customerName, row.customerHandle]),
    ).toEqual(
      expect.arrayContaining([
        ["I am Piret Kuusk", "Piret Kuusk", "@piretk"],
        ["I am Rein Saar", "Rein Saar", "@reinsaar"],
      ]),
    );
  });

  it("keeps the conversation when the customer changes the phone number", async () => {
    const before = await chatOf("Anu Mets");
    await meta.post(
      meta.whatsAppEvent({
        messages: [
          {
            from_user_id: "EE.777",
            id: "wamid-system",
            timestamp: "1798000000",
            type: "system",
            system: {
              type: "user_changed_number",
              user_id: "EE.777",
              previous_user_id: anu,
            },
          },
          {
            from_user_id: "EE.777",
            id: "wamid-after",
            timestamp: String(Math.floor(Date.now() / 1000)),
            type: "text",
            text: { body: "New number" },
          },
        ],
      }),
    );
    const after = await chatOf("Anu Mets");
    expect(after.conversation.number).toBe(before.conversation.number);
    expect(after.messages.at(-1)!.body).toBe("New number");
  });

  it("asks for a new connect when the token stops working", async () => {
    const { conversation } = await chatOf("Karl Oja");
    meta.endAccess();
    await expect(
      replyToConversation(db, mari, {
        number: conversation.number,
        body: "Hi",
      }),
    ).rejects.toThrow(/lost its access/);
    const own = await listChannels(db, mari.workspaceId);
    expect(own.find((item) => item.kind === "whatsapp")!.problem).toMatch(
      /Connect it again/,
    );
  });
});
