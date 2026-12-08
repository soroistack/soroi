import { Readable } from "node:stream";
import { eq, inArray, sql } from "drizzle-orm";
import sharp from "sharp";
import { group } from "~/features/groups/server/schema";
import { joinByInvite, createGroup } from "~/features/groups/server/service";
import { ingest } from "~/features/media/server/ingest";
import { authUser } from "~/features/members/server/auth-tables";
import { post } from "~/features/posts/server/schema";
import {
  addComment,
  createPost,
  toggleReaction,
} from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";

// Demo data for local dev. Needs the people from Soroi Account's seed.
// Mari is in both groups. Jaan is only in "Friends", Liis only in "Climbing",
// so each sees only their own group's posts. Link cards are fetched from the real sites.

const emails = ["mari@soroi.test", "jaan@soroi.test", "liis@soroi.test"];
const people = await db
  .select({ id: authUser.id, email: authUser.email })
  .from(authUser)
  .where(inArray(authUser.email, emails));
const idOf = (email: string) => {
  const found = people.find((row) => row.email === email);
  if (!found) throw new Error(`${email} is missing. Run the Account seed.`);
  return { userId: found.id };
};
const mari = idOf("mari@soroi.test");
const jaan = idOf("jaan@soroi.test");
const liis = idOf("liis@soroi.test");
const all = [mari, jaan, liis].map((row) => row.userId);

await db.delete(post).where(inArray(post.authorId, all));
await db.delete(group).where(inArray(group.createdBy, all));

async function makeGroup(name: string, members: { userId: string }[]) {
  const made = await createGroup(db, mari, { name });
  const [row] = await db
    .select({ token: group.inviteToken })
    .from(group)
    .where(eq(group.id, made.id));
  for (const member of members) await joinByInvite(db, member, row!.token);
  return made.id;
}

const friends = await makeGroup("Friends", [jaan]);
const climbing = await makeGroup("Climbing", [liis]);

async function meme() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080">
    <rect width="1080" height="1080" fill="#f2a65a"/>
    <text x="540" y="200" font-family="Impact, sans-serif" font-size="92" text-anchor="middle" fill="#161b2b">ME AT 9:00</text>
    <text x="540" y="290" font-family="sans-serif" font-size="48" text-anchor="middle" fill="#161b2b">"one small fix"</text>
    <circle cx="540" cy="620" r="190" fill="#161b2b"/>
    <circle cx="470" cy="580" r="26" fill="#f2a65a"/><circle cx="610" cy="580" r="26" fill="#f2a65a"/>
    <path d="M440 700 q100 -70 200 0" stroke="#f2a65a" stroke-width="18" fill="none"/>
    <text x="540" y="960" font-family="Impact, sans-serif" font-size="92" text-anchor="middle" fill="#161b2b">ME AT 2:00 AM</text>
  </svg>`;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const result = await ingest(db, {
    body: Readable.from([png]),
    fileName: "one-small-fix.png",
    declaredType: "image/png",
    ownerId: mari.userId,
  });
  if (result.status !== "ok") throw new Error(`Meme upload: ${result.status}`);
  return result.id;
}

type Seed = {
  by: { userId: string };
  to: string[];
  text?: string;
  url?: string;
  media?: () => Promise<string>;
  minutesAgo: number;
};

const seeds: Seed[] = [
  {
    by: liis,
    to: [climbing],
    url: "https://en.wikipedia.org/wiki/Bouldering",
    text: "Saturday at the wall? Reading up first.",
    minutesAgo: 60 * 26,
  },
  {
    by: jaan,
    to: [friends],
    url: "https://x.com/jack/status/20",
    text: "where it all started",
    minutesAgo: 60 * 20,
  },
  {
    by: liis,
    to: [climbing],
    url: "https://www.tiktok.com/@scout2015/video/6718335390845095173",
    minutesAgo: 60 * 9,
  },
  {
    by: jaan,
    to: [friends],
    url: "https://www.reddit.com/r/memes/comments/1h0q0cj/",
    minutesAgo: 60 * 5,
  },
  {
    by: liis,
    to: [climbing],
    url: "https://www.instagram.com/reel/C0kE0xLtlqk/",
    text: "this route looks unreal",
    minutesAgo: 140,
  },
  {
    by: mari,
    to: [friends],
    url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    text: "You know what this is. Click it anyway.",
    minutesAgo: 45,
  },
  {
    by: mari,
    to: [friends, climbing],
    media: meme,
    text: "every single time",
    minutesAgo: 8,
  },
];

const ids: string[] = [];
for (const seed of seeds) {
  const made = await createPost(db, seed.by, {
    groupIds: seed.to,
    text: seed.text,
    url: seed.url,
    mediaId: seed.media ? await seed.media() : null,
  });
  await db.execute(
    sql`update feed.post set created_at = now() - make_interval(mins => ${seed.minutesAgo}) where id = ${made.id}`,
  );
  ids.push(made.id);
  console.info(`Post ${made.id} ${seed.url ?? "(file)"}`);
}

const [, tweet, , , , rick, memePost] = ids;
await toggleReaction(db, mari, tweet!, "🔥");
await addComment(db, mari, tweet!, "museum piece");
await toggleReaction(db, jaan, rick!, "😂");
await toggleReaction(db, jaan, rick!, "😢");
await addComment(db, jaan, rick!, "I knew it before I clicked. Still clicked.");
await toggleReaction(db, jaan, memePost!, "😂");
await toggleReaction(db, liis, memePost!, "😂");
await addComment(db, liis, memePost!, "the 2 AM face is too real");
await addComment(db, jaan, memePost!, "it is always one more fix");

console.info(`Groups: Friends ${friends}, Climbing ${climbing}`);
await pool.end();
