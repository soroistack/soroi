import type { inferRouterOutputs } from "@trpc/server";
import type { CellFormat } from "~/features/workbooks/format";
import type { AppRouter } from "~/platform/root-router";
import { parseCellName } from "~/features/formulas/address";
import { PLAIN } from "~/features/workbooks/format";

export type DemoBook = inferRouterOutputs<AppRouter>["workbooks"]["get"];
export type DemoCell = DemoBook["tabs"][number]["cells"][number];

export const TRIP_TITLE = "Saaremaa in July";

// Two families on one trip. The screenshots show the same sheet.
export const COSTS: [what: string, paidBy: string, amount: string][] = [
  ["Ferry, both ways", "Tamm", "43.20"],
  ["Cabin, 3 nights", "Kask", "312"],
  ["Petrol", "Tamm", "68.36"],
  ["Smoked flounder", "Kask", "27.40"],
  ["Kayaks", "Tamm", "90"],
  ["Ice cream", "Kask", "14.80"],
];
export const NEW_CABIN_PRICE = "354";

/** A cell at an address like "C2". */
export function demoCell(
  address: string,
  input: string,
  format: Partial<CellFormat> = {},
): DemoCell {
  return { ...parseCellName(address)!, input, ...PLAIN, ...format };
}

const head = { bold: true };
const euro = { numberFormat: "euro" } as const;

export const headCells = [
  demoCell("A1", "What", head),
  demoCell("B1", "Paid by", head),
  demoCell("C1", "Amount", { ...head, align: "right" }),
];

export function costCells(
  [what, paidBy, amount]: (typeof COSTS)[number],
  row: number,
) {
  return [
    demoCell(`A${row}`, what),
    demoCell(`B${row}`, paidBy),
    demoCell(`C${row}`, amount, euro),
  ];
}

export function demoBook(
  tabs: {
    name: string;
    cells: DemoCell[];
    colWidths?: Record<string, number>;
  }[],
): DemoBook {
  return {
    id: "demo",
    title: TRIP_TITLE,
    shareId: null,
    updatedAt: new Date(0),
    tabs: tabs.map((tab, position) => ({
      colWidths: {},
      ...tab,
      id: String(position),
      position,
    })),
  };
}

const settled = { bold: true, fill: "green" } as const;

export const settleBook = demoBook([
  {
    name: "Costs",
    colWidths: { "0": 140, "1": 76, "2": 92 },
    cells: [
      ...headCells,
      ...COSTS.flatMap((cost, i) =>
        costCells(i === 1 ? [cost[0], cost[1], NEW_CABIN_PRICE] : cost, i + 2),
      ),
      demoCell("A9", "Tamm paid"),
      demoCell("C9", '=SUMIF(B2:B7,"Tamm",C2:C7)', euro),
      demoCell("A10", "Kask paid"),
      demoCell("C10", '=SUMIF(B2:B7,"Kask",C2:C7)', euro),
      demoCell(
        "A12",
        '=IF(C9=C10,"All square",IF(C9>C10,"Kask owes Tamm","Tamm owes Kask"))',
        settled,
      ),
      demoCell("B12", "", settled),
      demoCell("C12", "=ABS(C9-C10)/2", { ...settled, ...euro }),
    ],
  },
]);

export const emptyBook = demoBook([{ name: "Sheet1", cells: [] }]);

// The Excel file that the other family sends.
export const RASMUS_FILE = "rasmus.xlsx";
export const rasmusTabs = [
  {
    name: "Saaremaa",
    cells: [
      demoCell("A1", "Day", head),
      demoCell("B1", "What", head),
      demoCell("C1", "Euros", head),
      demoCell("A2", "2026-07-09"),
      demoCell("B2", "Cabin"),
      demoCell("C2", NEW_CABIN_PRICE),
      demoCell("A3", "2026-07-10"),
      demoCell("B3", "Flounder"),
      demoCell("C3", "27.40"),
      demoCell("A4", "2026-07-11"),
      demoCell("B4", "Ice cream"),
      demoCell("C4", "14.80"),
      demoCell("B6", "Together", head),
      demoCell("C6", "=SUM(C2:C4)", head),
    ],
  },
  {
    name: "Car",
    cells: [
      demoCell("A1", "Seats"),
      demoCell("B1", "7"),
      demoCell("A2", "People"),
      demoCell("B2", "6"),
      demoCell("A3", "Left for bags"),
      demoCell("B3", "=B1-B2"),
    ],
  },
];
