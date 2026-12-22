import { deflateSync } from "node:zlib";
import type { DocNode } from "~/features/pages/doc";
import type { PagePlan } from "~/features/pages/plan";
import { sealBytes } from "@soroi/encryption";
import { sql } from "drizzle-orm";
import { docLinks } from "~/features/pages/doc";
import { sealDoc, sealTitle } from "~/features/pages/server/sealed-page";
import { db, pool } from "~/platform/db";
import { keys } from "~/platform/encryption";
import { file, page, pageLink } from "~/platform/schema";

// Adds demo pages to the Acme workspace. Fixed ids keep the test links stable.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";
const SHARE_ID = "demo-trip-to-tartu";

const id = (n: number) => `5e7d0000-0000-4000-8000-00000000000${n}`;
const ids = {
  welcome: id(1),
  trip: id(2),
  packing: id(3),
  recipes: id(4),
  photo: id(9),
};

// A 480x270 gradient PNG, built here so the seed needs no image file.
function gradientPng() {
  const width = 480;
  const height = 270;
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      row[1 + x * 3] = 60 + Math.round((x / width) * 90);
      row[2 + x * 3] = 130 + Math.round((y / height) * 80);
      row[3 + x * 3] = 120;
    }
    rows.push(row);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (data: Buffer) => {
    let c = 0xffffffff;
    for (const byte of data) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(rows))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const text = (value: string, marks?: string[]): DocNode => ({
  type: "text",
  text: value,
  ...(marks ? { marks: marks.map((type) => ({ type })) } : {}),
});
const p = (...content: DocNode[]): DocNode => ({ type: "paragraph", content });
const h = (level: number, value: string): DocNode => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const link = (pageId: string): DocNode => ({
  type: "pageLink",
  attrs: { id: pageId },
});
const list = (...items: string[]): DocNode => ({
  type: "bulletList",
  content: items.map((item) => ({
    type: "listItem",
    content: [p(text(item))],
  })),
});
const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content });

// Dates near today, so the pages show in this week of Soroi Calendar.
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const when = (
  date: string,
  more: Partial<NonNullable<PagePlan["when"]>> = {},
) => ({
  date,
  time: null,
  endDate: null,
  endTime: null,
  remind: null,
  ...more,
});

const plans: Record<string, PagePlan> = {
  [ids.trip]: { when: when(day(2), { endDate: day(3) }), done: null },
  [ids.packing]: {
    when: when(day(1), { time: "18:00", endDate: day(1), endTime: "18:30" }),
    done: false,
  },
  [ids.recipes]: { when: when(day(-1)), done: true },
};

const pages: { id: string; title: string; doc: DocNode; shareId?: string }[] = [
  {
    id: ids.welcome,
    title: "Welcome to Notes",
    doc: doc(
      p(
        text("Pages save as you type. Type "),
        text("[[", ["code"]),
        text(" to link another page."),
      ),
      p(
        text("Paste or drop an image into a page. Press "),
        text("⌘K", ["code"]),
        text(" to find any page by its title or text."),
      ),
      p(text("Start with "), link(ids.trip), text(".")),
    ),
  },
  {
    id: ids.trip,
    title: "Trip to Tartu",
    shareId: SHARE_ID,
    doc: doc(
      h(2, "Plan"),
      p(
        text("Leave on "),
        text("Friday morning", ["bold"]),
        text(". Pack from the "),
        link(ids.packing),
        text(" the night before."),
      ),
      list(
        "Train at 7:12 from Balti jaam",
        "Lunch at the market",
        "Back on Sunday",
      ),
      {
        type: "image",
        attrs: { src: `/files/${ids.photo}`, alt: "Map of the route" },
      },
      h(2, "Food"),
      p(text("Cook once on Saturday. See "), link(ids.recipes), text(".")),
    ),
  },
  {
    id: ids.packing,
    title: "Packing list",
    doc: doc(list("Tent", "Stove and gas", "Rain jacket", "Power bank")),
  },
  {
    id: ids.recipes,
    title: "Recipes",
    doc: doc(
      h(2, "Camp pasta"),
      {
        type: "blockquote",
        content: [p(text("Boil the water first. Everything else waits."))],
      },
      {
        type: "codeBlock",
        content: [text("pasta 200 g\nwater 1 l\nsalt 1 tsp")],
      },
    ),
  },
];

const workspace = await db
  .execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
  .then((result) => result.rows[0]);
const owner = await db
  .execute<{ id: string }>(
    sql`select id from auth.users where email = ${OWNER}`,
  )
  .then((result) => result.rows[0]);
if (!workspace || !owner) {
  throw new Error(
    "No Acme workspace or Mari. Run `pnpm seed` in apps/account first.",
  );
}

await db.transaction(async (tx) => {
  await tx.delete(page).where(sql`${page.id} in ${pages.map((row) => row.id)}`);
  await tx.delete(file).where(sql`${file.id} = ${ids.photo}`);
  const bytes = gradientPng();
  await tx.insert(file).values({
    id: ids.photo,
    workspaceId: workspace.id,
    mime: "image/png",
    size: bytes.length,
    bytes: sealBytes(keys, "notes.file.bytes", ids.photo, bytes),
    createdBy: owner.id,
  });
  await tx.insert(page).values(
    pages.map((row, i) => ({
      id: row.id,
      workspaceId: workspace.id,
      title: sealTitle(keys, row.id, row.title),
      ...sealDoc(keys, row.id, row.doc),
      shareId: row.shareId ?? null,
      plan: plans[row.id] ?? null,
      createdBy: owner.id,
      updatedBy: owner.id,
      updatedAt: new Date(Date.now() - i * 3_600_000),
    })),
  );
  const links = pages.flatMap((row) =>
    docLinks(row.doc).map((toId) => ({ fromId: row.id, toId })),
  );
  await tx.insert(pageLink).values(links);
});

await pool.end();
console.info(`Seeded ${pages.length} pages in ${WORKSPACE}.`);
