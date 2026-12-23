import type { Book } from "~/features/formulas/evaluate";
import { cellKey } from "~/features/formulas/address";

type TabCells = {
  name: string;
  cells: { row: number; col: number; input: string }[];
};

export function bookOf(tabs: TabCells[]): Book {
  return {
    tabs: tabs.map((tab) => ({
      name: tab.name,
      cells: new Map(
        tab.cells
          .filter((item) => item.input !== "")
          .map((item) => [cellKey(item.row, item.col), item.input]),
      ),
    })),
  };
}
