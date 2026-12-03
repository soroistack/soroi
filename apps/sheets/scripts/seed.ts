import { inArray, sql } from "drizzle-orm";
import { parseCellName } from "~/features/formulas/address";
import { db, pool } from "~/platform/db";
import { cell, tab, workbook } from "~/platform/schema";

// Demo sheets in Acme. The people and the workspace come from the account seed: run `pnpm seed` in apps/account first.
// Fixed ids make a second run replace the demo data and keep links stable.
const WORKSPACE = "Acme";
const id = (n: number) =>
  `5ee70000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

const [workspace] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
).rows;
const [mari] = (
  await db.execute<{ id: string }>(
    sql`select id from auth.users where email = 'mari@soroi.test'`,
  )
).rows;
if (!workspace || !mari)
  throw new Error(
    "No Acme workspace or Mari. Run `pnpm seed` in apps/account first.",
  );

type DemoTab = {
  id: string;
  name: string;
  widths?: Record<string, number>;
  rows: string[][];
  bold?: string[];
};
type DemoBook = { id: string; title: string; tabs: DemoTab[] };

const books: DemoBook[] = [
  {
    id: id(1),
    title: "Team budget 2027",
    tabs: [
      {
        id: id(11),
        name: "Budget",
        widths: { "0": 180, "4": 120 },
        bold: ["A1", "B1", "C1", "D1", "E1", "A10", "B10", "C10", "D10", "E10"],
        rows: [
          ["Item", "Q1", "Q2", "Q3", "Year"],
          ["Office rent", "4500", "4500", "4500", "=SUM(B2:D2)"],
          ["Servers", "620", "640", "700", "=SUM(B3:D3)"],
          ["Laptops", "3200", "", "1600", "=SUM(B4:D4)"],
          ["Team offsite", "", "2400", "", "=SUM(B5:D5)"],
          [
            "Software",
            "=Prices!B2*6",
            "=Prices!B2*6",
            "=Prices!B2*7",
            "=SUM(B6:D6)",
          ],
          ["Coffee", "180", "180", "195", "=SUM(B7:D7)"],
          ["Training", "900", "", "1200", "=SUM(B8:D8)"],
          [],
          ["Total", "=SUM(B2:B8)", "=SUM(C2:C8)", "=SUM(D2:D8)", "=SUM(E2:E8)"],
          [
            "Change",
            "",
            '=ROUND((C10-B10)/B10*100,1)&"%"',
            '=ROUND((D10-C10)/C10*100,1)&"%"',
            "",
          ],
          [
            "Over 10 000?",
            '=IF(B10>10000,"yes","no")',
            '=IF(C10>10000,"yes","no")',
            '=IF(D10>10000,"yes","no")',
            "",
          ],
        ],
      },
      {
        id: id(12),
        name: "Prices",
        widths: { "0": 160 },
        bold: ["A1", "B1"],
        rows: [
          ["Licence", "Per month"],
          ["Design tools", "54"],
          ["Average", "=AVERAGE(B2:B2)"],
        ],
      },
    ],
  },
  {
    id: id(2),
    title: "Trip to Tartu",
    tabs: [
      {
        id: id(21),
        name: "Costs",
        widths: { "0": 140, "1": 90, "2": 90 },
        bold: ["A1", "B1", "C1", "E1", "F1"],
        rows: [
          ["What", "Who paid", "Amount", "", "Person", "Paid"],
          ["Train tickets", "Mari", "42", "", "Mari", "=SUMIF(B2:B7,E2,C2:C7)"],
          ["Hotel", "Jaan", "236", "", "Jaan", "=SUMIF(B2:B7,E3,C2:C7)"],
          ["Dinner", "Liis", "88.40", "", "Liis", "=SUMIF(B2:B7,E4,C2:C7)"],
          ["Museum", "Mari", "36", "", "Each", "=ROUND(SUM(C2:C7)/3,2)"],
          ["Lunch", "Jaan", "51.20", "", "Rows", "=COUNTA(A2:A7)"],
          ["Taxi", "Liis", "18"],
        ],
      },
    ],
  },
];

await db.transaction(async (tx) => {
  await tx.delete(workbook).where(
    inArray(
      workbook.id,
      books.map((book) => book.id),
    ),
  );
  for (const book of books) {
    await tx.insert(workbook).values({
      id: book.id,
      workspaceId: workspace.id,
      title: book.title,
      createdBy: mari.id,
      updatedBy: mari.id,
    });
    for (const [position, item] of book.tabs.entries()) {
      await tx.insert(tab).values({
        id: item.id,
        workbookId: book.id,
        name: item.name,
        position,
        colWidths: item.widths ?? {},
      });
      const bold = new Set(item.bold ?? []);
      const cells = item.rows.flatMap((line, row) =>
        line.flatMap((input, col) =>
          input === "" ? [] : [{ row, col, input }],
        ),
      );
      if (cells.length) {
        await tx.insert(cell).values(
          cells.map((c) => ({
            tabId: item.id,
            ...c,
            bold: [...bold].some((address) => {
              const at = parseCellName(address)!;
              return at.row === c.row && at.col === c.col;
            }),
            updatedBy: mari.id,
          })),
        );
      }
    }
  }
});

await pool.end();
console.info(`Seeded ${books.length} sheets in ${WORKSPACE}.`);
