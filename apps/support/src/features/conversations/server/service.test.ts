import { randomUUID } from "node:crypto";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  conversationCounts,
  getConversation,
  listConversations,
  replyToConversation,
  updateConversation,
} from "~/features/conversations/server/service";
import { receiveEmail } from "~/features/email/server/inbound";
import { testOutbox } from "~/features/email/server/mailer";
import { ensureInbox, updateInbox } from "~/features/inbox/server/service";
import { tools } from "~/features/mcp/server/tools";
import { handleWidgetRequest } from "~/features/widget/server/widget-api";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const person = (name: string, ws = workspaceId): Actor & { name: string } => ({
  userId: randomUUID(),
  workspaceId: ws,
  isAdmin: false,
  name,
});
const mari = person("Mari Tamm");
const jaan = person("Jaan Kask");
const stranger = person("Other Person", otherWorkspace);
const domain = "support.soroi.localhost";

let key = "";
let emailName = "";

function visitorToken() {
  return randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
}

async function widget(
  action: string,
  token: string | null,
  body?: unknown,
  origin = "https://shop.example",
) {
  const headers = new Headers({ origin, "content-type": "application/json" });
  if (token) headers.set("x-visitor-token", token);
  const response = await handleWidgetRequest(
    new Request(
      `http://support.soroi.localhost:3220/api/widget/${key}/${action}`,
      {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined,
      },
    ),
    key,
    action,
  );
  return {
    status: response.status,
    data: (await response.json()) as {
      conversation: { status: string; hasEmail: boolean } | null;
      messages: { author: string; body: string; name: string | null }[];
      error?: string;
    },
  };
}

beforeAll(async () => {
  for (const [id, name] of [
    [workspaceId, "Acme Shop"],
    [otherWorkspace, "Other"],
  ])
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${id}, ${name})`,
    );
  for (const who of [mari, jaan, stranger]) {
    const email = `${who.name.split(" ")[0]!.toLowerCase()}-${who.userId.slice(0, 8)}@soroi.test`;
    await db.execute(
      sql`insert into auth.users (id, email, name) values (${who.userId}, ${email}, ${who.name})`,
    );
    await db.execute(
      sql`insert into auth.members (workspace_id, user_id, role) values (${who.workspaceId}, ${who.userId}, 'member')`,
    );
  }
  const inbox = await ensureInbox(db, workspaceId, "team@acme.test");
  key = inbox.publicKey;
  emailName = inbox.emailName;
});

beforeEach(() => {
  testOutbox.length = 0;
});

afterAll(async () => {
  await db.execute(
    sql`delete from support.inbox where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.members where workspace_id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.workspaces where id in (${workspaceId}, ${otherWorkspace})`,
  );
  await db.execute(
    sql`delete from auth.users where id in (${mari.userId}, ${jaan.userId}, ${stranger.userId})`,
  );
  await pool.end();
});

describe("inbox", () => {
  it("makes one inbox per workspace, named after it", async () => {
    const again = await ensureInbox(db, workspaceId, null);
    expect(again.publicKey).toBe(key);
    expect(again.name).toBe("Acme Shop");
    expect(emailName).toMatch(/^acme-shop/);
    expect(again.notifyEmail).toBe("team@acme.test");
  });

  it("refuses a bad e-mail name and a taken one", async () => {
    const other = await ensureInbox(db, otherWorkspace, null);
    await expect(
      updateInbox(db, workspaceId, { emailName: "Bad Name!" }),
    ).rejects.toThrow(/small letters/);
    await expect(
      updateInbox(db, workspaceId, { emailName: other.emailName }),
    ).rejects.toThrow(/taken/);
  });

  it("gives no workspace a reserved e-mail name", async () => {
    await expect(
      updateInbox(db, workspaceId, { emailName: "Postmaster" }),
    ).rejects.toThrow(/reserved/);
    const reserved = randomUUID();
    await db.execute(
      sql`insert into auth.workspaces (id, name) values (${reserved}, 'Security')`,
    );
    const made = await ensureInbox(db, reserved, null);
    expect(made.emailName).toMatch(/^security-.+/);
    await db.execute(
      sql`delete from support.inbox where workspace_id = ${reserved}`,
    );
    await db.execute(sql`delete from auth.workspaces where id = ${reserved}`);
  });
});

describe("chat widget", () => {
  const visitor = visitorToken();

  it("shows the inbox name and greeting without a token", async () => {
    const { status, data } = await widget("config", null);
    expect(status).toBe(200);
    expect(data).toMatchObject({ name: "Acme Shop" });
  });

  it("starts a conversation and tells the team by e-mail", async () => {
    const { status, data } = await widget("messages", visitor, {
      body: "How do I change my delivery address?",
      pageUrl: "https://shop.example/orders",
    });
    expect(status).toBe(200);
    expect(data.messages).toHaveLength(1);
    expect(data.conversation).toEqual({ status: "open", hasEmail: false });
    const notice = testOutbox.find((mail) => mail.to === "team@acme.test");
    expect(notice?.subject).toMatch(/^New question #1: How do I change/);
    expect(notice?.text).toContain("/inbox/1");
  });

  it("keeps the next message in the same conversation", async () => {
    await widget("messages", visitor, { body: "Order 1042." });
    const { conversation, messages } = await getConversation(db, mari, 1);
    expect(messages.map((item) => item.body)).toEqual([
      "How do I change my delivery address?",
      "Order 1042.",
    ]);
    expect(conversation.waiting).toBe(true);
    expect(conversation.pageUrl).toBe("https://shop.example/orders");
    expect(testOutbox).toHaveLength(0);
  });

  it("shows another visitor nothing", async () => {
    const { data } = await widget("thread", visitorToken());
    expect(data.messages).toEqual([]);
    expect((await widget("thread", "short", undefined)).status).toBe(400);
  });

  it("e-mails the answer to a visitor who left an address", async () => {
    await widget("contact", visitor, { email: "Kati@Example.com" });
    const reply = {
      id: randomUUID(),
      number: 1,
      body: "Open the order and press Change address.",
    };
    const sent = await replyToConversation(db, jaan, reply);
    const again = await replyToConversation(db, jaan, reply);
    expect(again.message.id).toBe(sent.message.id);
    expect(testOutbox).toHaveLength(1);
    expect(sent.emailed).toBe(true);
    expect(sent.conversation.waiting).toBe(false);
    expect(sent.conversation.assigneeId).toBe(jaan.userId);
    const mail = testOutbox[0]!;
    expect(mail.to).toBe("kati@example.com");
    expect(mail.from).toMatch(/^Acme Shop </);
    expect(mail.replyTo).toMatch(
      new RegExp(`^${emailName}\\+[0-9a-f]{24}@${domain}$`),
    );
    expect(mail.text).toContain("Jaan Kask, Acme Shop");
    const { data } = await widget("thread", visitor);
    expect(data.messages.at(-1)).toMatchObject({
      author: "team",
      name: "Jaan",
    });
  });

  it("threads the customer's e-mail reply and drops the quote", async () => {
    const { conversation } = await getConversation(db, mari, 1);
    const sent = await replyToConversation(db, mari, {
      number: 1,
      body: "Did it work?",
    });
    expect(sent.emailed).toBe(true);
    const number = await receiveEmail(db, {
      from: "Kati Kask <kati@example.com>",
      to: [testOutbox[0]!.replyTo!],
      subject: "Re: How do I change my delivery address?",
      text: "Yes, done. Thanks!\n\nOn Tue, 8 Dec 2026, Acme Shop wrote:\n> Did it work?",
      html: null,
      messageId: "<m1@example.com>",
    });
    expect(number).toBe(conversation.number);
    const after = await getConversation(db, mari, 1);
    expect(after.messages.at(-1)).toMatchObject({
      author: "customer",
      source: "email",
      body: "Yes, done. Thanks!",
    });
    expect(after.conversation.waiting).toBe(true);
    expect(after.conversation.customerName).toBe("Kati Kask");
  });

  it("ignores the same e-mail twice", async () => {
    const again = await receiveEmail(db, {
      from: "kati@example.com",
      to: [`${emailName}@${domain}`],
      subject: "Hello",
      text: "Same",
      html: null,
      messageId: "<m1@example.com>",
    });
    expect(again).toBeNull();
  });

  it("threads the next reply under the customer's e-mail", async () => {
    await replyToConversation(db, mari, { number: 1, body: "Great." });
    expect(testOutbox[0]?.headers?.["In-Reply-To"]).toBe("<m1@example.com>");
  });

  it("signs once when the person and the inbox have the same name", async () => {
    await updateInbox(db, workspaceId, { name: "Mari Tamm" });
    await replyToConversation(db, mari, { number: 1, body: "Bye." });
    await updateInbox(db, workspaceId, { name: "Acme Shop" });
    expect(testOutbox[0]!.text.match(/Mari Tamm/g)).toHaveLength(1);
  });

  it("starts a new conversation after the old one is closed", async () => {
    await updateConversation(db, mari, { number: 1, status: "closed" });
    const { data } = await widget("messages", visitor, {
      body: "One more question",
    });
    expect(data.messages).toHaveLength(1);
    const { conversation } = await getConversation(db, mari, 2);
    expect(conversation.subject).toBe("One more question");
  });
});

describe("e-mail in", () => {
  it("starts a conversation from a new e-mail", async () => {
    const number = await receiveEmail(db, {
      from: "Peeter <peeter@example.com>",
      to: ["someone@else.test", `${emailName}@${domain}`],
      subject: "Fwd: Invoice question",
      text: null,
      html: "<p>Where is my invoice?</p>",
      messageId: "<p1@example.com>",
    });
    const found = await getConversation(db, mari, number!);
    expect(found.conversation).toMatchObject({
      subject: "Invoice question",
      channel: "email",
      customerName: "Peeter",
      customerEmail: "peeter@example.com",
    });
    expect(found.messages[0]!.body).toBe("Where is my invoice?");
  });

  it("starts a new conversation when a stranger writes to a reply address", async () => {
    const { conversation } = await getConversation(db, mari, 1);
    const [{ reply_key: replyKey }] = (
      await db.execute<{ reply_key: string }>(
        sql`select reply_key from support.conversation where id = ${conversation.id}`,
      )
    ).rows as [{ reply_key: string }];
    const number = await receiveEmail(db, {
      from: "mallory@example.com",
      to: [`${emailName}+${replyKey}@${domain}`],
      subject: "Re: hi",
      text: "Let me in",
      html: null,
      messageId: "<x1@example.com>",
    });
    expect(number).not.toBe(1);
  });

  it("drops e-mail to an unknown inbox", async () => {
    expect(
      await receiveEmail(db, {
        from: "a@example.com",
        to: [`nobody-here@${domain}`],
        subject: "Hi",
        text: "Hi",
        html: null,
        messageId: null,
      }),
    ).toBeNull();
  });
});

describe("team inbox", () => {
  it("filters by status and assignee and counts what waits", async () => {
    const open = await listConversations(db, mari);
    expect(open.every((item) => item.status === "open")).toBe(true);
    const closed = await listConversations(db, mari, { status: "closed" });
    expect(closed.map((item) => item.number)).toEqual([1]);
    const unassigned = await listConversations(db, mari, { assignee: "none" });
    expect(unassigned.length).toBe(open.length);
    await updateConversation(db, mari, { number: 2, assigneeId: mari.userId });
    expect(
      (await listConversations(db, mari, { assignee: "me" })).map(
        (item) => item.number,
      ),
    ).toEqual([2]);
    const counts = await conversationCounts(db, mari);
    expect(counts).toMatchObject({ open: open.length, mine: 1 });
    expect(counts.waiting).toBe(open.length);
    expect(
      (await listConversations(db, mari, { status: "all", query: "invoice" }))
        .length,
    ).toBe(1);
  });

  it("keeps workspaces apart", async () => {
    await expect(getConversation(db, stranger, 1)).rejects.toThrow(
      /no conversation #1/,
    );
    await expect(
      updateConversation(db, mari, { number: 2, assigneeId: stranger.userId }),
    ).rejects.toThrow(/Only people in the workspace/);
  });

  it("refuses widgets on sites that are not allowed", async () => {
    await updateInbox(db, workspaceId, {
      allowedOrigins: ["shop.example"],
    });
    expect((await widget("config", null)).status).toBe(200);
    expect(
      (await widget("config", null, undefined, "https://evil.example")).status,
    ).toBe(403);
    await updateInbox(db, workspaceId, { allowedOrigins: [] });
  });
});

describe("mcp tools", () => {
  const ctx = {
    db,
    actor: { ...mari, canWrite: true, clientName: "Claude Code" },
    baseUrl: "http://support.soroi.localhost:3220",
  };
  const tool = (name: string) => tools.find((item) => item.name === name)!;

  it("lists what waits, reads a conversation and answers it", async () => {
    const listed = await tool("list_conversations").run(ctx, {
      waitingOnly: true,
    });
    const rows = listed.data as { number: number; url: string }[];
    expect(rows.length).toBeGreaterThan(0);
    const number = rows[0]!.number;
    expect(rows[0]!.url).toBe(`${ctx.baseUrl}/inbox/${number}`);
    const read = await tool("get_conversation").run(ctx, { number });
    expect(
      (read.data as { messages: unknown[] }).messages.length,
    ).toBeGreaterThan(0);
    const answered = await tool("reply").run(ctx, {
      number,
      text: "Thanks, sorted.",
      close: true,
    });
    expect(answered.text).toMatch(/and closed it/);
    const { conversation, messages } = await getConversation(db, mari, number);
    expect(conversation.status).toBe("closed");
    expect(messages.at(-1)?.via).toBe("Claude Code");
  });

  it("assigns by name and tells the inbox address", async () => {
    await tool("update_conversation").run(ctx, {
      number: 2,
      assignee: "Jaan Kask",
    });
    expect((await getConversation(db, mari, 2)).conversation.assigneeId).toBe(
      jaan.userId,
    );
    await expect(
      tool("update_conversation").run(ctx, {
        number: 2,
        assignee: "Nobody Here",
      }),
    ).rejects.toThrow(/Nobody in the workspace/);
    const inbox = await tool("get_inbox").run(ctx, {});
    expect((inbox.data as { address: string }).address).toBe(
      `${emailName}@${domain}`,
    );
  });
});
