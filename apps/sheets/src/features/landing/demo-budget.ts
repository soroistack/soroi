import type { inferRouterOutputs } from "@trpc/server";
import type { CellFormat } from "~/features/workbooks/format";
import type { AppRouter } from "~/platform/root-router";
import { parseCellName } from "~/features/formulas/address";
import { PLAIN } from "~/features/workbooks/format";

export type DemoBook = inferRouterOutputs<AppRouter>["workbooks"]["get"];
export type DemoCell = DemoBook["tabs"][number]["cells"][number];

export const BUDGET_TITLE = "New sauna";

export const COSTS: [what: string, price: string][] = [
  ["Boards", "1284.50"],
  ["Stove", "690"],
  ["Chimney", "486"],
  ["Door", "265"],
  ["Work", "1680"],
];
export const NEW_STOVE_PRICE = "890";
export const BUDGET = "5000";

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
  demoCell("B1", "Price", { ...head, align: "right" }),
];

export function costCells([what, price]: (typeof COSTS)[number], row: number) {
  return [demoCell(`A${row}`, what), demoCell(`B${row}`, price, euro)];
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
    title: BUDGET_TITLE,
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

const left = { bold: true, fill: "green" } as const;

export const budgetBook = demoBook([
  {
    name: "Costs",
    colWidths: { "0": 150, "1": 110 },
    cells: [
      ...headCells,
      ...COSTS.flatMap(([what, price], i) =>
        costCells([what, i === 1 ? NEW_STOVE_PRICE : price], i + 2),
      ),
      demoCell("A8", "Total", head),
      demoCell("B8", "=SUM(B2:B7)", { ...head, ...euro }),
      demoCell("A9", "Budget"),
      demoCell("B9", BUDGET, euro),
      demoCell("A10", "Left", left),
      demoCell("B10", "=B9-B8", { ...left, ...euro }),
    ],
  },
]);

export const OFFER_FILE = "offer-rasmus.xlsx";
export const offerBook = demoBook([
  {
    name: "Work",
    colWidths: { "0": 130, "1": 70, "2": 80 },
    cells: [
      demoCell("A1", "What", head),
      demoCell("B1", "Hours", head),
      demoCell("C1", "Euros", head),
      demoCell("A2", "Frame and walls"),
      demoCell("B2", "26"),
      demoCell("C2", "=B2*30"),
      demoCell("A3", "Ceiling"),
      demoCell("B3", "10"),
      demoCell("C3", "=B3*30"),
      demoCell("A4", "Benches"),
      demoCell("B4", "8"),
      demoCell("C4", "=B4*30"),
      demoCell("A5", "Stove and door"),
      demoCell("B5", "12"),
      demoCell("C5", "=B5*30"),
      demoCell("A7", "Together", head),
      demoCell("B7", "=SUM(B2:B5)", head),
      demoCell("C7", "=SUM(C2:C5)", head),
    ],
  },
  {
    name: "Days",
    cells: [
      demoCell("A1", "Hours"),
      demoCell("B1", "=Work!B7"),
      demoCell("A2", "Hours a day"),
      demoCell("B2", "8"),
      demoCell("A3", "Days", head),
      demoCell("B3", "=B1/B2", head),
    ],
  },
]);
