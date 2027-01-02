import type { RecipientStatus } from "~/features/newsletters/newsletter-status";
import type { Actor } from "~/platform/actor";
import { blockAddress } from "~/features/blocks/server/service";
import { contact } from "~/features/contacts/server/schema";
import {
  autumnMail,
  gujiMail,
  holidayMail,
  wholesaleMail,
} from "~/features/landing/demo-mails";
import { prepareMail } from "~/features/newsletters/server/mail-html";
import { newsletter, recipient } from "~/features/newsletters/server/schema";
import { saveSender } from "~/features/settings/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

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
for (const table of ["newsletter", "contact", "block", "sender"])
  await pool.query(`delete from newsletters.${table} where workspace_id = $1`, [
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
  postalAddress: "Kask & Tamm OÜ, Telliskivi 60a, 10412 Tallinn",
});
const gone = [people[20]!.address, people[63]!.address, people[142]!.address];

async function past(
  about: { subject: string; previewText: string; tags: string[]; days: number },
  html: string,
) {
  const startedAt = ago(about.days);
  const finishedAt = new Date(startedAt.getTime() + 94_000);
  const [row] = await db
    .insert(newsletter)
    .values({
      workspaceId,
      createdBy: owner.userId,
      subject: about.subject,
      previewText: about.previewText,
      tags: about.tags,
      html: prepareMail(html),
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
        newsletterId: row!.id,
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
  autumnMail,
);
await past(
  {
    subject: "Wholesale prices from December",
    previewText: "What changes for cafes",
    tags: ["cafe"],
    days: 26,
  },
  wholesaleMail,
);
for (const address of gone)
  await blockAddress(db, workspaceId, address, "unsubscribed");

await db.insert(newsletter).values([
  {
    workspaceId,
    createdBy: owner.userId,
    subject: "Closed for a week, orders until 22 January",
    previewText: "Subscriptions come three days early",
    tags: ["subscription"],
    html: prepareMail(holidayMail),
    status: "scheduled",
    scheduledAt: new Date(Date.now() + 14 * DAY),
  },
  {
    workspaceId,
    createdBy: owner.userId,
    subject: "New beans from Guji, and a tasting on Saturday",
    previewText: "Peach, jasmine, and eight free seats",
    tags: [],
    html: prepareMail(gujiMail),
  },
]);

await pool.end();
console.info(`Seeded Newsletters in ${workspaceName}.`);
