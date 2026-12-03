import { deflateSync } from "node:zlib";
import type { DocMark, DocNode } from "~/features/documents/doc";
import { sql } from "drizzle-orm";
import { docText } from "~/features/documents/doc";
import { db, pool } from "~/platform/db";
import { document, file } from "~/platform/schema";

// Adds demo documents to the Acme workspace. Fixed ids keep the test links stable.
// The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
const WORKSPACE = "Acme";
const OWNER = "mari@soroi.test";
const SHARE_ID = "demo-winter-tyre-offer";

const id = (n: number) => `d0c50000-0000-4000-8000-00000000000${n}`;
const ids = {
  offer: id(1),
  contract: id(2),
  minutes: id(3),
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

type Mark = string | DocMark;

const text = (value: string, marks?: Mark[]): DocNode => ({
  type: "text",
  text: value,
  ...(marks
    ? {
        marks: marks.map((mark) =>
          typeof mark === "string" ? { type: mark } : mark,
        ),
      }
    : {}),
});
const style = (attrs: Record<string, string>): DocMark => ({
  type: "textStyle",
  attrs,
});
const p = (...content: DocNode[]): DocNode => ({ type: "paragraph", content });
const aligned = (textAlign: string, ...content: DocNode[]): DocNode => ({
  type: "paragraph",
  attrs: { textAlign },
  content,
});
const h = (level: number, value: string): DocNode => ({
  type: "heading",
  attrs: { level },
  content: [text(value)],
});
const list = (ordered: boolean, ...items: string[]): DocNode => ({
  type: ordered ? "orderedList" : "bulletList",
  ...(ordered ? { attrs: { start: 1 } } : {}),
  content: items.map((item) => ({
    type: "listItem",
    content: [p(text(item))],
  })),
});
const cell = (
  type: "tableCell" | "tableHeader",
  value: string,
  align?: string,
): DocNode => ({
  type,
  attrs: { colspan: 1, rowspan: 1, colwidth: null },
  // An empty cell has an empty paragraph: ProseMirror refuses empty text nodes.
  content: [
    value === ""
      ? { type: "paragraph" }
      : align
        ? aligned(align, text(value))
        : p(text(value)),
  ],
});
const table = (head: string[], ...rows: string[][]): DocNode => ({
  type: "table",
  content: [
    {
      type: "tableRow",
      content: head.map((value) => cell("tableHeader", value)),
    },
    ...rows.map((row) => ({
      type: "tableRow",
      content: row.map((value, i) =>
        cell("tableCell", value, i === row.length - 1 ? "right" : undefined),
      ),
    })),
  ],
});
const doc = (...content: DocNode[]): DocNode => ({ type: "doc", content });

const clause = (n: number, title: string, body: string) => [
  h(3, `${n}. ${title}`),
  { ...aligned("justify", text(body)) },
];

const LOREM =
  "The parties agree that this clause applies for the whole term of the agreement. Notices are sent in writing to the e-mail addresses given above, and a notice counts as received on the next working day. Neither party may pass its rights under this agreement to a third party without the written consent of the other party.";

const documents: {
  id: string;
  title: string;
  body: DocNode;
  pageSize?: "a4" | "letter";
  shareId?: string;
}[] = [
  {
    id: ids.offer,
    title: "Offer: winter tyre change for the Acme fleet",
    shareId: SHARE_ID,
    body: doc(
      aligned("right", text("Acme Logistics OÜ", ["bold"])),
      aligned(
        "right",
        text("Tallinn, 3 December 2026", [style({ color: "#666666" })]),
      ),
      h(1, "Winter tyre change offer"),
      p(
        text(
          "Dear Mari, thank you for your request. Below is our offer for changing the tyres of ",
        ),
        text("12 vans", ["bold"]),
        text(" before "),
        text("15 December", [
          "bold",
          { type: "highlight", attrs: { color: "#fff59d" } },
        ]),
        text(". All prices include VAT."),
      ),
      table(
        ["Service", "Count", "Price"],
        ["Tyre change on rims", "12", "540 €"],
        ["Wheel balancing", "48", "336 €"],
        ["Tyre hotel, one season", "12", "480 €"],
        ["Total", "", "1 356 €"],
      ),
      h(2, "What is included"),
      list(
        false,
        "Pickup and return of every van at your depot",
        "Torque check after 50 km",
        "Photos of the tread depth of every tyre",
      ),
      {
        type: "image",
        attrs: {
          src: `/files/${ids.photo}`,
          alt: "Route of the service van",
          width: 360,
        },
      },
      p(
        text("The offer is valid for "),
        text("30 days", ["underline"]),
        text(". Questions: "),
        text("service@acme.test", [
          { type: "link", attrs: { href: "mailto:service@acme.test" } },
        ]),
        text("."),
      ),
      { type: "pageBreak" },
      h(2, "Terms"),
      list(
        true,
        "Payment within 14 days of the invoice.",
        "A van that is not at the depot at the agreed time is charged a callout fee of 35 €.",
        "Damaged rims are reported before the work starts.",
      ),
      p(text("Kind regards,")),
      p(
        text("Jaan Tamm", [
          style({
            fontFamily:
              '"Times New Roman", "Liberation Serif", Tinos, Times, serif',
            fontSize: "14pt",
          }),
        ]),
      ),
    ),
  },
  {
    id: ids.contract,
    title: "Office rental agreement",
    pageSize: "letter",
    body: doc(
      aligned(
        "center",
        text("OFFICE RENTAL AGREEMENT", ["bold", style({ fontSize: "16pt" })]),
      ),
      aligned("center", text("No. 2026/14", [style({ color: "#666666" })])),
      ...Array.from({ length: 14 }, (_, i) =>
        clause(
          i + 1,
          [
            "Parties",
            "Premises",
            "Term",
            "Rent",
            "Deposit",
            "Utilities",
            "Use of the premises",
            "Repairs",
            "Insurance",
            "Access",
            "Ending the agreement",
            "Return of the premises",
            "Disputes",
            "Final terms",
          ][i]!,
          LOREM,
        ),
      ).flat(),
      table(
        ["Landlord", "Tenant"],
        ["Signature", "Signature"],
        ["Date", "Date"],
      ),
    ),
  },
  {
    id: ids.minutes,
    title: "Board meeting minutes",
    body: doc(
      h(1, "Board meeting"),
      p(text("3 December 2026, 10:00 to 11:30, Tallinn office.", ["italic"])),
      h(2, "Present"),
      list(false, "Mari Maasikas, chair", "Jaan Tamm", "Liis Kask"),
      h(2, "Decisions"),
      list(
        true,
        "Approve the 2027 budget as presented.",
        "Move the winter service start to 7 December.",
        "Liis prepares the hiring plan by 20 December.",
      ),
      {
        type: "blockquote",
        content: [p(text("Next meeting: 14 January 2027."))],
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
  await tx
    .delete(document)
    .where(sql`${document.id} in ${documents.map((row) => row.id)}`);
  await tx.delete(file).where(sql`${file.id} = ${ids.photo}`);
  const bytes = gradientPng();
  await tx.insert(file).values({
    id: ids.photo,
    workspaceId: workspace.id,
    mime: "image/png",
    size: bytes.length,
    bytes,
    createdBy: owner.id,
  });
  await tx.insert(document).values(
    documents.map((row, i) => ({
      id: row.id,
      workspaceId: workspace.id,
      title: row.title,
      body: row.body,
      text: docText(row.body),
      pageSize: row.pageSize ?? "a4",
      shareId: row.shareId ?? null,
      createdBy: owner.id,
      updatedBy: owner.id,
      updatedAt: new Date(Date.now() - i * 3_600_000),
    })),
  );
});

await pool.end();
console.info(`Seeded ${documents.length} documents in ${WORKSPACE}.`);
