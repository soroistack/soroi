import type { MadeUpKind } from "~/features/ses/server/made-up-event";
import type { Actor } from "~/platform/actor";
import { sql } from "drizzle-orm";
import { addDomain, checkDomain } from "~/features/domains/server/service";
import { recordEvent } from "~/features/emails/server/events";
import { email } from "~/features/emails/server/schema";
import { createKey } from "~/features/keys/server/service";
import { madeUpEvent } from "~/features/ses/server/made-up-event";
import { applySesEvent } from "~/features/ses/server/ses-events";
import { addSuppression } from "~/features/suppressions/server/service";
import {
  createWebhook,
  listWebhooks,
} from "~/features/webhooks/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Demo e-mails for local work and landing shots, in the workspace of SEED_WORKSPACE
// (default "Acme"). It deletes that workspace's Send data first.
if (env.APP_ENV === "production") throw new Error("Never seed production.");

const workspaceName = process.env.SEED_WORKSPACE ?? "Acme";
const { rows: owners } = await pool.query<{
  user_id: string;
  workspace_id: string;
}>(
  "select m.user_id, m.workspace_id from auth.members m join auth.workspaces w on w.id = m.workspace_id where w.name = $1 and m.role = 'owner' limit 1",
  [workspaceName],
);
if (!owners[0])
  throw new Error(`No workspace "${workspaceName}". Run Account's seed first.`);
const owner: Actor = {
  userId: owners[0].user_id,
  workspaceId: owners[0].workspace_id,
  isAdmin: true,
};
const { workspaceId } = owner;
for (const table of [
  "webhook",
  "email",
  "suppression",
  "domain",
  "api_key",
  "sender_pause",
])
  await pool.query(`delete from send.${table} where workspace_id = $1`, [
    workspaceId,
  ]);

const shop = await addDomain(db, owner, "kaskjatamm.test");
await checkDomain(db, owner, shop.id);
await addDomain(db, owner, "uudised.kaskjatamm.ee");
const shopKey = await createKey(db, owner, {
  name: "Online shop",
  access: "send",
});
const accountsKey = await createKey(db, owner, {
  name: "Accounting",
  access: "full",
});

const layout = (title: string, body: string) =>
  `<div style="font-family:Georgia,serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#2b2320"><p style="font-size:15px;letter-spacing:.02em;margin:0 0 28px">Kask &amp; Tamm Coffee</p><h1 style="font-size:26px;line-height:1.25;margin:0 0 16px">${title}</h1>${body}<p style="font-size:13px;color:#7a6c64;margin-top:32px">Kask &amp; Tamm Coffee, Telliskivi 60, Tallinn</p></div>`;

const people = [
  "grete.saar@kodupost.ee",
  "peeter@magi.ee",
  "marco@caffe-nord.fi",
  "kati.kask@kodupost.ee",
  "liis.ojamaa@tartumaja.ee",
  "andres.pihlak@pihlakehitus.ee",
  "helena@rannakohvik.ee",
  "juhan.lepp@kodupost.ee",
  "sofia.lindqvist@bryggan.se",
  "tauri@vesiratas.ee",
  "merle.rand@tartumaja.ee",
  "oskar.kivi@kodupost.ee",
  "anna.berzina@kafija.lv",
];

type Letter = {
  from: string;
  subject: string;
  body: string;
  keyId: string;
  tag: string;
};

function letter(number: number): Letter {
  const order = 1204 - number;
  const total = (18.4 + ((number * 7.35) % 61)).toFixed(2);
  const from = "Kask & Tamm Coffee <tellimused@kaskjatamm.test>";
  switch (number % 4) {
    case 0:
      return {
        from,
        subject: `Your order ${order} is on its way`,
        body: "<p>We roasted your beans this morning and handed them to the courier. They arrive in one or two working days.</p><p>Tip: let them rest until Friday. They taste better.</p>",
        keyId: shopKey.id,
        tag: "shipped",
      };
    case 1:
      return {
        from,
        subject: `Thank you for order ${order}`,
        body: `<p>We got your order.</p><p>Ethiopia Guji, 2 x 250 g<br>House espresso, 1 kg</p><p>Total ${total} €</p>`,
        keyId: shopKey.id,
        tag: "order",
      };
    case 2:
      return {
        from: "Kask & Tamm accounts <arved@kaskjatamm.test>",
        subject: `Invoice ${2600 - number} for ${total} €`,
        body: `<p>Here is your invoice for ${total} €. It is due in 14 days.</p>`,
        keyId: accountsKey.id,
        tag: "invoice",
      };
    default:
      return {
        from,
        subject: "Set a new password",
        body: "<p>You asked for a new password. The link in this e-mail works for one hour.</p>",
        keyId: shopKey.id,
        tag: "password",
      };
  }
}

async function past(
  number: number,
  to: string,
  minutesAgo: number,
  kinds: MadeUpKind[],
) {
  const { from, subject, body, keyId, tag } = letter(number);
  const at = new Date(Date.now() - minutesAgo * 60_000);
  const messageId = `seed-${crypto.randomUUID()}`;
  const [row] = await db
    .insert(email)
    .values({
      workspaceId,
      keyId,
      fromHeader: from,
      fromDomain: "kaskjatamm.test",
      to: [to],
      cc: [],
      bcc: [],
      replyTo: ["tere@kaskjatamm.test"],
      subject,
      html: layout(subject, body),
      text: body.replaceAll(/<br>|<\/p>/g, "\n").replaceAll(/<[^>]+>/g, ""),
      headers: {},
      tags: [{ name: "type", value: tag }],
      status: "sending",
      nextAttemptAt: at,
      attempts: 1,
      sesMessageId: messageId,
      sentAt: at,
      createdAt: at,
    })
    .returning();
  await recordEvent(db, row!.id, {
    type: "sent",
    recipient: "",
    detail: {},
    at: new Date(at.getTime() + 1_000),
  });
  for (const [index, kind] of kinds.entries()) {
    await applySesEvent(
      db,
      madeUpEvent(kind, {
        emailId: row!.id,
        messageId,
        recipient: to,
        at: new Date(at.getTime() + 4_000 + index * 23 * 60_000),
      }),
    );
  }
}

const special: Record<number, [string, MadeUpKind[]]> = {
  2: ["info@vana-pood.ee", ["bounce"]],
  5: ["merle.rand@tartumaja.ee", ["delay"]],
  9: ["kadri.aas@kodupost.ee", ["delivery", "complaint"]],
  14: ["tellimus@seebikoda.ee", ["soft-bounce"]],
  71: ["jaan.tamme@endine-too.ee", ["bounce"]],
};
for (let number = 0; number < 160; number++) {
  const [to, kinds] = special[number] ?? [
    people[(number * 5) % people.length]!,
    ["delivery"],
  ];
  await past(number, to, 3 + number * 41 + number * number, kinds);
}
await addSuppression(db, owner, "ara.kirjuta@kodupost.ee");
await db.execute(
  sql`update send.suppression s set created_at = e.created_at from send.email e where e.id = s.email_id and s.workspace_id = ${workspaceId}`,
);
await createWebhook(db, owner, {
  url:
    process.env.SEED_WEBHOOK_URL ?? "https://pood.kaskjatamm.test/hooks/send",
  events: ["delivered", "bounced", "complained", "suppressed", "failed"],
});

const [hook] = await listWebhooks(db, owner);

await pool.end();
console.info(`Seeded Send in ${workspaceName}.`);
console.info(`API key of "Accounting": ${accountsKey.key}`);
console.info(`Signing secret of the webhook: ${hook!.secret}`);
