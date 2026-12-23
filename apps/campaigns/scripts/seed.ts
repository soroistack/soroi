import type { RecipientStatus } from "~/features/campaigns/campaign-status";
import type { ContentPart } from "~/features/campaigns/content";
import type { Actor } from "~/platform/actor";
import { blockAddress } from "~/features/blocks/server/service";
import { campaign, recipient } from "~/features/campaigns/server/schema";
import { contact } from "~/features/contacts/server/schema";
import { connectSend, saveSender } from "~/features/settings/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

// Demo contacts and campaigns for local work, in the workspace of SEED_WORKSPACE (default "Acme").
// It deletes that workspace's Campaigns data first. SEED_SEND_KEY and SEED_SEND_SECRET connect
// it to a running local Soroi Send; Send's own seed prints both.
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
for (const table of ["campaign", "contact", "block", "sender"])
  await pool.query(`delete from campaigns.${table} where workspace_id = $1`, [
    workspaceId,
  ]);

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY);

const first =
  "Grete Peeter Marco Kati Liis Andres Helena Juhan Sofia Tauri Merle Oskar Anna Kadri Jaan Maarja Rasmus Triin Kaspar Eliise Siim Laura Henri Piret Toomas Kristiina Markus Aino".split(
    " ",
  );
const last =
  "Saar Mägi Kask Ojamaa Pihlak Lepp Lindqvist Rand Kivi Berzina Aas Tamme Kuusk Põld Sepp Raudsepp Vaher".split(
    " ",
  );
const plain = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/[^a-z]/g, "");

// Every address ends with .test, so no demo mail can reach a person.
const people = Array.from({ length: 214 }, (_, index) => {
  const given = first[index % first.length]!;
  const family = last[(index * 5 + Math.floor(index / 28)) % last.length]!;
  const isCafe = index % 9 === 4;
  const agreed = index % 23 !== 11;
  return {
    address: isCafe
      ? `tere@${plain(family)}${index}.test`
      : `${plain(given)}.${plain(family)}${index}@kodupost.test`,
    name: `${given} ${family}`,
    tags: [
      isCafe ? "cafe" : "shop",
      ...(index % 4 === 1 ? ["subscription"] : []),
      ...(index % 7 === 2 ? ["tasting"] : []),
    ].sort(),
    consentAt: agreed ? ago(12 + index * 2.3) : null,
    consentSource: agreed
      ? index % 3
        ? "Checkbox at the online shop"
        : "Sign-up sheet at the Telliskivi shop"
      : "",
    createdAt: ago(12 + index * 2.3),
  };
});
// Send in development answers these with a made-up bounce or complaint.
for (const [index, address] of [
  [31, "bounce@endine-too.test"],
  [77, "complaint@kodupost.test"],
  [118, "bounce@vana-pood.test"],
] as const)
  Object.assign(people[index]!, {
    address,
    consentAt: ago(90),
    consentSource: "Checkbox at the online shop",
  });
await db.insert(contact).values(people.map((row) => ({ ...row, workspaceId })));

await saveSender(db, owner, {
  fromName: "Kask & Tamm Coffee",
  fromAddress: "uudised@kaskjatamm.test",
  replyTo: "tere@kaskjatamm.test",
  postalAddress: "Kask & Tamm OÜ\nTelliskivi 60a, 10412 Tallinn",
  accent: "#1f6f54",
});
const { SEED_SEND_KEY, SEED_SEND_SECRET } = process.env;
if (SEED_SEND_KEY && SEED_SEND_SECRET)
  await connectSend(db, owner, {
    apiKey: SEED_SEND_KEY,
    webhookSecret: SEED_SEND_SECRET,
  });

type Part = ContentPart extends infer P
  ? P extends { id: string }
    ? Omit<P, "id">
    : never
  : never;
const parts = (...items: Part[]) =>
  items.map((item) => ({ ...item, id: crypto.randomUUID() }) as ContentPart);

const gone = [people[20]!.address, people[63]!.address, people[142]!.address];

async function past(
  about: { subject: string; previewText: string; tags: string[]; days: number },
  content: ContentPart[],
) {
  const startedAt = ago(about.days);
  const finishedAt = new Date(startedAt.getTime() + 94_000);
  const [row] = await db
    .insert(campaign)
    .values({
      workspaceId,
      createdBy: owner.userId,
      subject: about.subject,
      previewText: about.previewText,
      tags: about.tags,
      parts: content,
      status: "sent",
      startedAt,
      finishedAt,
      updatedAt: finishedAt,
    })
    .returning();
  const audience = people.filter(
    (person) =>
      person.consentAt &&
      person.consentAt < startedAt &&
      (!about.tags.length ||
        person.tags.some((tag) => about.tags.includes(tag))),
  );
  await db.insert(recipient).values(
    audience.map((person, index) => {
      const softBounce = index === 17;
      const status: RecipientStatus = softBounce ? "bounced" : "delivered";
      const left = gone.includes(person.address);
      return {
        campaignId: row!.id,
        workspaceId,
        address: person.address,
        status,
        reason: softBounce ? "The mailbox is full" : "",
        tries: 1,
        postedAt: startedAt,
        unsubscribedAt: left
          ? new Date(startedAt.getTime() + (index + 3) * 600_000)
          : null,
      };
    }),
  );
}

await past(
  {
    subject: "Our autumn roast is here",
    previewText: "Plum, cocoa and a little smoke",
    tags: [],
    days: 58,
  },
  parts(
    { kind: "heading", text: "Our autumn roast is here" },
    {
      kind: "text",
      text: "We blended beans from Huila and Sidamo for the dark evenings. It tastes of plum and cocoa.",
    },
    {
      kind: "button",
      label: "See the autumn roast",
      url: "https://kaskjatamm.test/sygis",
    },
  ),
);
await past(
  {
    subject: "Wholesale prices from December",
    previewText: "What changes for cafes",
    tags: ["cafe"],
    days: 26,
  },
  parts(
    { kind: "heading", text: "Wholesale prices from December" },
    {
      kind: "text",
      text: "Green coffee costs more this year. From 1 December a kilo of House espresso is **17.40 €** for cafes, up from 16.20 €.\n\nOrders until 30 November keep the old price.",
    },
  ),
);
for (const address of gone)
  await blockAddress(db, workspaceId, address, "unsubscribed");

await db.insert(campaign).values([
  {
    workspaceId,
    createdBy: owner.userId,
    subject: "Closed for the holidays, orders until 22 January",
    previewText: "",
    tags: ["subscription"],
    parts: parts(
      { kind: "heading", text: "We rest for a week in January" },
      {
        kind: "text",
        text: "The roastery is closed from 23 to 30 January. Order by the 22nd and your beans leave before the break.",
      },
    ),
    status: "scheduled",
    scheduledAt: new Date(Date.now() + 24 * DAY),
  },
  {
    workspaceId,
    createdBy: owner.userId,
    subject: "New beans from Guji, and a tasting on Saturday",
    previewText: "Peach, jasmine, and eight free seats",
    tags: [],
    parts: parts(
      { kind: "heading", text: "Guji is back on the shelf" },
      {
        kind: "text",
        text: "The new harvest from Guji in Ethiopia arrived on Tuesday. We roast it light, so the peach and jasmine stay. A 250 g bag is **11.90 €**.",
      },
      {
        kind: "button",
        label: "Order Guji",
        url: "https://kaskjatamm.test/pood/guji",
      },
      { kind: "line" },
      { kind: "heading", text: "Taste it with us" },
      {
        kind: "text",
        text: "Saturday at 11.00 in the Telliskivi shop. We brew three coffees next to each other. There are eight seats and it costs nothing. [Save your seat](https://kaskjatamm.test/degusteerimine).",
      },
    ),
  },
]);

await pool.end();
console.info(`Seeded Campaigns in ${workspaceName}.`);
