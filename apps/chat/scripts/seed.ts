import { randomUUID } from "node:crypto";
import { copyFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type { Actor } from "~/platform/actor";
import { eq, sql } from "drizzle-orm";
import { channel } from "~/features/channels/server/schema";
import {
  createChannel,
  ensureDefaultChannel,
  joinChannel,
  markRead,
  openDirect,
} from "~/features/channels/server/service";
import { attachment } from "~/features/files/server/schema";
import { ensureFileFolder, filePath } from "~/features/files/server/storage";
import { message } from "~/features/messages/server/schema";
import { sendMessage } from "~/features/messages/server/service";
import { db, pool } from "~/platform/db";

// Demo chat in Acme: #general, #design-review, #releases and #random, a thread, a direct message and a screenshot.
// The people come from the account seed: run `pnpm seed` in apps/account first. A second run replaces Acme's chat.
const WORKSPACE = "Acme";

const [workspace] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
).rows;
if (!workspace) {
  throw new Error("No Acme workspace. Run `pnpm seed` in apps/account first.");
}
const people = Object.fromEntries(
  (
    await db.execute<{ id: string; email: string; role: string }>(
      sql`select u.id, u.email, m.role from auth.users u join auth.members m on m.user_id = u.id where m.workspace_id = ${workspace.id}`,
    )
  ).rows.map((row) => [row.email.split("@")[0]!, row]),
);
const actor = (name: string): Actor => {
  const row = people[name];
  if (!row) throw new Error(`No ${name}@soroi.test in Acme.`);
  return {
    userId: row.id,
    workspaceId: workspace.id,
    isAdmin: row.role === "owner" || row.role === "admin",
  };
};
const mari = actor("mari");
const jaan = actor("jaan");
const liis = actor("liis");
const dev = actor("dev");

await db.delete(channel).where(eq(channel.workspaceId, workspace.id));

// Messages get times in the past, in the order they are written.
let minutesAgo = 60 * 24 * 3;
async function say(
  who: Actor,
  channelId: string,
  body: string,
  options: { gap?: number; parentId?: string; attachmentIds?: string[] } = {},
) {
  minutesAgo -= options.gap ?? 3;
  const sent = await sendMessage(db, who, {
    channelId,
    body,
    parentId: options.parentId,
    attachmentIds: options.attachmentIds,
  });
  const at = new Date(Date.now() - minutesAgo * 60_000);
  await db
    .update(message)
    .set({ createdAt: at })
    .where(eq(message.id, sent.id));
  if (options.parentId)
    await db
      .update(message)
      .set({ lastReplyAt: at })
      .where(eq(message.id, options.parentId));
  await db
    .update(channel)
    .set({ lastMessageAt: at })
    .where(eq(channel.id, channelId));
  return sent;
}

for (const person of [mari, jaan, liis, dev])
  await ensureDefaultChannel(db, person);
const general = await ensureDefaultChannel(db, mari);
const design = await createChannel(db, liis, {
  name: "design-review",
  topic: "Screens and flows before they ship.",
});
const releases = await createChannel(db, jaan, {
  name: "releases",
  topic: "What goes out and when.",
});
await createChannel(db, dev, { name: "random", topic: "Anything else." });
for (const person of [mari, jaan]) await joinChannel(db, person, design.id);
for (const person of [mari, liis, dev])
  await joinChannel(db, person, releases.id);

await say(mari, general.id, "Morning all. Planning at 10:00 as usual.", {
  gap: 0,
});
await say(jaan, general.id, "I'll be 5 minutes late, train is slow today.");
await say(liis, general.id, "Same room as last week?");
await say(mari, general.id, "Yes, the small one. Coffee is on me.");

minutesAgo -= 60 * 6;
await say(
  liis,
  design.id,
  "New booking page is ready for a look: https://booking.acme.test/preview",
);
const screenshot = randomUUID();
const source = resolve("../split/src/features/landing/shots/main-light.webp");
await ensureFileFolder(screenshot);
await copyFile(source, filePath(screenshot));
await db.insert(attachment).values({
  id: screenshot,
  workspaceId: workspace.id,
  channelId: design.id,
  uploaderId: liis.userId,
  name: "booking-page.webp",
  type: "image/webp",
  size: (await stat(source)).size,
  width: 1600,
  height: 1000,
});
const shot = await say(
  liis,
  design.id,
  "This is the summary step. @Mari Tamm does the price line read right to you?",
  {
    attachmentIds: [screenshot],
  },
);
await say(
  mari,
  design.id,
  "Looks clean. I would show the total with VAT first.",
  { parentId: shot.id },
);
await say(
  jaan,
  design.id,
  "Agree. Also `total` should round per line, like the invoices.",
  { parentId: shot.id },
);
await say(liis, design.id, "Done both, updated the preview.", {
  parentId: shot.id,
  gap: 40,
});

minutesAgo -= 60 * 10;
await say(
  jaan,
  releases.id,
  "Release 2.4 goes out Thursday. Changes:\n```\n- booking summary step\n- faster search\n- fixed the export date bug\n```",
);
await say(dev, releases.id, "Migrations are tested on a copy of prod.");
await say(mari, releases.id, "Thanks. @jaan please post here when it is live.");

const direct = await openDirect(db, mari, liis.userId);
await say(
  mari,
  direct.id,
  "Can you send me the logo files for the client deck?",
  { gap: 30 },
);
await say(liis, direct.id, "Sure, in a minute.");

minutesAgo = 25;
await say(jaan, general.id, "Lunch at 12:30? The Thai place opened again.", {
  gap: 0,
});
await say(dev, general.id, "I'm in.");

// Mari has read everything but the last two messages of #general and the reply in the thread.
await markRead(db, mari, design.id, shot.seq + 2);
await markRead(db, mari, releases.id, Number.MAX_SAFE_INTEGER);
await markRead(db, mari, direct.id, Number.MAX_SAFE_INTEGER);
const [beforeLunch] = (
  await db.execute<{ seq: string }>(
    sql`select max(seq)::text as seq from chat.message where channel_id = ${general.id} and body like 'Yes, the small one%'`,
  )
).rows;
await markRead(db, mari, general.id, Number(beforeLunch?.seq ?? 0));

await pool.end();
console.info(`Seeded the chat of ${WORKSPACE}.`);
