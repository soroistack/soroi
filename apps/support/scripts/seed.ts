import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import {
  addCustomerMessage,
  replyToConversation,
  updateConversation,
} from "~/features/conversations/server/service";
import { ensureInbox } from "~/features/inbox/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Demo conversations for local work and landing shots, in the workspace of SEED_WORKSPACE
// (default "Acme"). It deletes that workspace's Support data first.
if (env.APP_ENV === "production") throw new Error("Never seed production.");

const workspaceName = process.env.SEED_WORKSPACE ?? "Acme";
const { rows: workspaces } = await pool.query<{ id: string }>(
  "select id from auth.workspaces where name = $1 limit 1",
  [workspaceName],
);
const workspaceId = workspaces[0]?.id;
if (!workspaceId)
  throw new Error(`No workspace "${workspaceName}". Run Account's seed first.`);
const { rows: members } = await pool.query<{ id: string; email: string }>(
  "select u.id, u.email from auth.members m join auth.users u on u.id = m.user_id where m.workspace_id = $1 order by m.created_at",
  [workspaceId],
);
const person = (prefix: string): Actor => {
  const found = members.find((m) => m.email.startsWith(prefix)) ?? members[0]!;
  return { userId: found.id, workspaceId, isAdmin: false };
};
const mari = person("mari@");
const jaan = person("jaan@");

await pool.query("delete from support.inbox where workspace_id = $1", [
  workspaceId,
]);
const inbox = await ensureInbox(db, workspaceId, null);
await pool.query(
  "update support.inbox set name = $2, greeting = $3 where id = $1",
  [
    inbox.id,
    "Kask & Tamm Coffee",
    "Hi! Ask us about orders, beans or brewing. We answer within a few hours.",
  ],
);

type Step =
  | { who: "customer"; text: string; minutesAgo: number }
  | { who: Actor; text: string; minutesAgo: number };

async function conversation(
  start: {
    name: string | null;
    email: string | null;
    channel: "chat" | "email";
    subject?: string;
    pageUrl?: string;
  },
  steps: Step[],
  after?: { status?: "closed"; assignee?: Actor | null },
) {
  let conversationId: string | null = null;
  let number = 0;
  for (const step of steps) {
    if (step.who === "customer") {
      const saved = await addCustomerMessage(db, inbox, {
        body: step.text,
        source: start.channel,
        conversationId,
        subject: start.subject,
        customerName: start.name,
        customerEmail: start.email,
        visitorHash: start.channel === "chat" ? `seed-${Math.random()}` : null,
        pageUrl: start.pageUrl,
        emailMessageId:
          start.channel === "email"
            ? `<seed-${Math.random()}@example.com>`
            : null,
      });
      conversationId = saved.conversation.id;
      number = saved.conversation.number;
    } else {
      await replyToConversation(db, step.who, { number, body: step.text });
    }
    const when = sql`now() - make_interval(mins => ${step.minutesAgo})`;
    await db.execute(
      sql`update support.message set created_at = ${when} where id = (select id from support.message where conversation_id = ${conversationId} order by created_at desc limit 1)`,
    );
    await db.execute(
      sql`update support.conversation set last_message_at = ${when}, created_at = least(created_at, ${when}) where id = ${conversationId}`,
    );
  }
  if (after) {
    await updateConversation(db, mari, {
      number,
      status: after.status,
      assigneeId:
        after.assignee === undefined
          ? undefined
          : (after.assignee?.userId ?? null),
    });
  }
}

await conversation(
  {
    name: "Grete Saar",
    email: null,
    channel: "chat",
    pageUrl: "https://kaskjatamm.ee/beans/ethiopia-guji",
  },
  [
    {
      who: "customer",
      text: "Which of your beans would you pick for an AeroPress? I like it fruity, not too dark.",
      minutesAgo: 2900,
    },
    {
      who: jaan,
      text: "Ethiopia Guji is the one. Light roast, berries and a bit of jasmine. Try 15 g, 92 °C, 2 minutes.",
      minutesAgo: 2880,
    },
    { who: "customer", text: "Perfect, thank you!", minutesAgo: 2870 },
  ],
  { status: "closed" },
);
await conversation(
  {
    name: "Peeter Mägi",
    email: "peeter@magi.ee",
    channel: "email",
    subject: "Invoice for November without our VAT number",
  },
  [
    {
      who: "customer",
      text: "Hello,\n\nthe invoice for our November order (1017) is missing our VAT number EE101234567. Could you send a new one?\n\nPeeter",
      minutesAgo: 1500,
    },
    {
      who: mari,
      text: "Hi Peeter, sorry about that. A new invoice with your VAT number is on its way. It replaces the old one.",
      minutesAgo: 1440,
    },
  ],
  { status: "closed" },
);
await conversation(
  {
    name: "Marco Rossi",
    email: "marco@caffe-nord.fi",
    channel: "email",
    subject: "Wholesale prices for a café in Helsinki",
  },
  [
    {
      who: "customer",
      text: "Hi! We run a small café in Helsinki and use about 12 kg a week. Do you have wholesale prices, and do you ship to Finland?",
      minutesAgo: 600,
    },
    {
      who: mari,
      text: "Hi Marco! Yes to both. From 10 kg a week the price is 21 € per kg, shipping to Helsinki takes two days. Shall I send samples first?",
      minutesAgo: 560,
    },
    {
      who: "customer",
      text: "Samples would be great: the Guji and the house espresso, please. Our address is Fredrikinkatu 21, Helsinki.",
      minutesAgo: 45,
    },
  ],
  { assignee: mari },
);
await conversation(
  {
    name: null,
    email: null,
    channel: "chat",
    pageUrl: "https://kaskjatamm.ee/subscriptions",
  },
  [
    {
      who: "customer",
      text: "Can I pause my subscription for January? We are away for three weeks.",
      minutesAgo: 26,
    },
  ],
);
await conversation(
  {
    name: "Kati Kask",
    email: "kati@example.com",
    channel: "chat",
    pageUrl: "https://kaskjatamm.ee/account/orders/1042",
  },
  [
    {
      who: "customer",
      text: "Hi! I ordered the Ethiopia beans on Monday (order 1042). Can I still change the delivery address?",
      minutesAgo: 9,
    },
    {
      who: jaan,
      text: "Hi Kati! Yes, it has not shipped yet. Send me the new address here and I will change it.",
      minutesAgo: 6,
    },
    {
      who: "customer",
      text: "Great, thanks! It is Kase 5, Tallinn 10130. Please leave it at the door.",
      minutesAgo: 2,
    },
  ],
);

await pool.end();
console.info(`Seeded Support in ${workspaceName}.`);
