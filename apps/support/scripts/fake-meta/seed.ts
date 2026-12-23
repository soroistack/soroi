import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { connectChannel } from "~/features/channels/server/service";
import { handleMetaWebhook } from "~/features/channels/server/webhook";
import { connectWhatsApp } from "~/features/channels/server/whatsapp-signup";
import { conversation } from "~/features/conversations/server/schema";
import { replyToConversation } from "~/features/conversations/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

import { PAGES, PHONE, WABA_ID, type FakeKind } from "./accounts";
import { startFakeMeta } from "./server";

// Connects the fake accounts to the workspace of SEED_WORKSPACE and lets the fake customers write.
// Run it after the seed, while `pnpm fake-meta` is off, with the same FAKE_META_STATE.
const { rows } = await pool.query<{ user_id: string; workspace_id: string }>(
  "select m.user_id, m.workspace_id from auth.members m join auth.workspaces w on w.id = m.workspace_id where w.name = $1 and m.role = 'owner' limit 1",
  [process.env.SEED_WORKSPACE ?? "Acme"],
);
const owner: Actor = {
  userId: rows[0]!.user_id,
  workspaceId: rows[0]!.workspace_id,
  isAdmin: true,
};
const meta = await startFakeMeta({
  url: env.META_FAKE_URL!,
  appId: env.META_APP_ID!,
  appSecret: env.META_APP_SECRET!,
  stateFile: process.env.FAKE_META_STATE,
  deliver: async (body, headers) => {
    const url = `${env.BASE_URL}/api/meta/webhook`;
    const request = new Request(url, { method: "POST", headers, body });
    return (await handleMetaWebhook(request)).status;
  },
});

const page = PAGES[0]!;
const token = "fake-page-seed";
meta.state.tokens[token] = { kind: "page", pageId: page.id };
meta.state.subscribed.push(page.id);
const subscribed = async () => {};
await connectChannel(
  db,
  owner,
  {
    kind: "messenger",
    externalId: page.id,
    accountId: page.id,
    name: page.name,
    handle: null,
  },
  token,
  subscribed,
);
await connectChannel(
  db,
  owner,
  {
    kind: "instagram",
    externalId: page.instagram!.id,
    accountId: page.id,
    name: page.instagram!.name,
    handle: `@${page.instagram!.username}`,
  },
  token,
  subscribed,
);
await connectWhatsApp(db, owner, {
  code: meta.loginCode(null),
  wabaId: WABA_ID,
  phoneNumberId: PHONE.id,
  pin: "424242",
});

const say = (
  kind: FakeKind,
  customerId: string,
  minutesAgo: number,
  text: string,
  photo = false,
) => meta.write({ kind, customerId, text, minutesAgo, photo });

async function answer(
  kind: FakeKind,
  customerId: string,
  minutesAgo: number,
  body: string,
) {
  const [row] = await db
    .select()
    .from(conversation)
    .where(eq(conversation.customerRef, customerId));
  const sent = await replyToConversation(db, owner, {
    number: row!.number,
    body,
  });
  const when = sql`now() - make_interval(mins => ${minutesAgo})`;
  await db.execute(
    sql`update support.message set created_at = ${when} where id = ${sent.message.id}`,
  );
  await db.execute(
    sql`update support.conversation set last_message_at = ${when} where id = ${row!.id}`,
  );
  meta.thread(kind, customerId).at(-1)!.at = Date.now() - minutesAgo * 60_000;
}

const DAY = 24 * 60;
const liis = "25401177823094";
const toomas = "25401190015526";
const ene = "25401203377418";
const hanna = "1784630071925513";
const anu = "EE.13491208655302741918";
const karl = "EE.20817734410956623471";
const siim = "EE.30455120987712345506";

await say("messenger", ene, 8 * DAY, "Kas laupäeval saab poest kohvi kätte?");
await say(
  "messenger",
  toomas,
  2 * DAY + 37,
  "Tere, kas saaksin arve OÜ Lepiku Ehitus nimele? Tellimus 1031.",
);
await say("whatsapp", karl, DAY + 95, "Do you roast on Fridays too?");
await say(
  "whatsapp",
  anu,
  148,
  "Tere! Tellisin eile 2 kg espressot, kas see jõuab enne jõule?",
);
await say("whatsapp", anu, 147, "Aadress on Pikk 14, Viljandi");
await say("instagram", hanna, 64, "Hi! Do you ship to Finland?");
await answer(
  "instagram",
  hanna,
  58,
  "Hi Hanna! Yes, it takes two days by courier and costs 6.90 €.",
);
const slip = await say("instagram", hanna, 41, "ups, wrong chat");
await say(
  "instagram",
  hanna,
  40,
  "Great. And do you have decaf at the moment?",
);
await meta.unsend("instagram", hanna, slip.id);
await say("whatsapp", siim, 33, "Kas teil saab kinkekaarti osta?");
await say("messenger", liis, 12, "Tere! Minu Guji kott jõudis katkisena.");
await say("messenger", liis, 11, "", true);

// The names load a moment after the messages.
await new Promise((resolve) => setTimeout(resolve, 1500));
await meta.stop();
await pool.end();
console.info("The fake customers wrote.");
