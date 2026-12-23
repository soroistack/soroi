import type { Area } from "~/features/formulas/address";
import type {
  Actor,
  CellInput,
  WorkbookData,
} from "~/features/workbooks/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  areaName,
  cellName,
  colIndex,
  MAX_COLS,
  MAX_ROWS,
  parseArea,
  parseCellName,
} from "~/features/formulas/address";
import { createEvaluator } from "~/features/formulas/evaluate";
import { displayValue } from "~/features/formulas/values";
import { bookOf } from "~/features/workbooks/book";
import {
  ALIGNS,
  FILLS,
  formatOf,
  NUMBER_FORMATS,
  PLAIN,
} from "~/features/workbooks/format";
import {
  addTab,
  createWorkbook,
  editLines,
  getWorkbook,
  listWorkbooks,
  setCells,
} from "~/features/workbooks/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const fail = (text: string): ToolOutput => ({ isError: true, text });
const READ_LIMIT = 5000;

const sheetUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/s/${id}`;

const sheetRef = z
  .string()
  .min(1)
  .describe("The sheet id, or its exact title.");
const tabRef = z
  .string()
  .optional()
  .describe("The tab name. Default: the first tab.");
const rowsSchema = z
  .array(
    z
      .array(z.union([z.string(), z.number(), z.boolean(), z.null()]))
      .max(MAX_COLS),
  )
  .max(10_000)
  .describe(
    'Rows of cells, top to bottom. A cell is a value, or a formula that starts with "=". An empty string or null clears the cell.',
  );

// A sheet by id or by title. The most recently changed one wins when two share a title.
async function findSheet(ctx: ToolContext, ref: string) {
  const sheets = await listWorkbooks(ctx.db, ctx.actor);
  const wanted = ref.trim().toLowerCase();
  return (
    sheets.find((row) => row.id === ref.trim()) ??
    sheets.find((row) => row.title.toLowerCase() === wanted)
  );
}

function findTab(book: WorkbookData, ref: string | undefined) {
  if (!ref) return book.tabs[0];
  const wanted = ref.trim().toLowerCase();
  return book.tabs.find((tab) => tab.name.toLowerCase() === wanted);
}

async function loadSheet(
  ctx: ToolContext,
  sheet: string,
  tabName: string | undefined,
) {
  const found = await findSheet(ctx, sheet);
  if (!found) return { error: `No sheet "${sheet}". Call list_sheets.` };
  const book = await getWorkbook(ctx.db, ctx.actor, found.id);
  const tab = findTab(book, tabName);
  if (!tab) {
    return {
      error: `No tab "${tabName}". Tabs: ${book.tabs.map((row) => row.name).join(", ")}.`,
    };
  }
  return { book, tab };
}

function cellText(value: string | number | boolean | null) {
  if (value === null) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  return String(value);
}

function rowsToCells(
  rows: (string | number | boolean | null)[][],
  top: number,
  left: number,
): CellInput[] | string {
  const cells: CellInput[] = [];
  for (const [r, line] of rows.entries()) {
    for (const [c, value] of line.entries()) {
      const row = top + r;
      const col = left + c;
      if (row >= MAX_ROWS || col >= MAX_COLS)
        return "The rows go past the last row or column.";
      cells.push({ row, col, input: cellText(value) });
    }
  }
  return cells;
}

function usedArea(cells: { row: number; col: number }[]): Area | null {
  if (!cells.length) return null;
  return {
    top: 0,
    left: 0,
    bottom: Math.max(...cells.map((item) => item.row)),
    right: Math.max(...cells.map((item) => item.col)),
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_sheets",
    title: "List sheets",
    description: "Lists the spreadsheets of the workspace, last changed first.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const sheets = await listWorkbooks(ctx.db, ctx.actor);
      return {
        text: `${sheets.length} sheet${sheets.length === 1 ? "" : "s"}.`,
        data: sheets.map((row) => ({
          id: row.id,
          title: row.title,
          updatedAt: row.updatedAt.toISOString(),
          url: sheetUrl(ctx, row.id),
        })),
      };
    },
  }),
  defineTool({
    name: "read_sheet",
    title: "Read sheet",
    description: `Reads one tab of a sheet: the shown values as rows, from A1 or from the top left of range, and the formulas by cell. Lists the tabs too. At most ${READ_LIMIT} cells.`,
    write: false,
    input: z.object({
      sheet: sheetRef,
      tab: tabRef,
      range: z
        .string()
        .optional()
        .describe("Cells to read, like A1:F40. Default: every used cell."),
    }),
    run: async (ctx, input) => {
      const loaded = await loadSheet(ctx, input.sheet, input.tab);
      if ("error" in loaded) return fail(loaded.error!);
      const { book, tab } = loaded;
      const area = input.range ? parseArea(input.range) : usedArea(tab.cells);
      if (input.range && !area) return fail("Give range like A1:F40.");
      const tabs = book.tabs.map((row) => row.name);
      if (!area) {
        return {
          text: `"${tab.name}" is empty. Open ${sheetUrl(ctx, book.id)}`,
          data: { tabs, rows: [] },
        };
      }
      const size = (area.bottom - area.top + 1) * (area.right - area.left + 1);
      if (size > READ_LIMIT) {
        return fail(
          `${areaName(area)} has ${size} cells. Read at most ${READ_LIMIT} at once with range.`,
        );
      }
      const evaluator = createEvaluator(bookOf(book.tabs));
      const index = book.tabs.indexOf(tab);
      const rows: string[][] = [];
      for (let row = area.top; row <= area.bottom; row++) {
        const line: string[] = [];
        for (let col = area.left; col <= area.right; col++) {
          line.push(displayValue(evaluator.value(index, row, col)));
        }
        rows.push(line);
      }
      const formulas = Object.fromEntries(
        tab.cells
          .filter(
            (item) =>
              item.input.startsWith("=") &&
              item.row >= area.top &&
              item.row <= area.bottom &&
              item.col >= area.left &&
              item.col <= area.right,
          )
          .map((item) => [cellName(item.row, item.col), item.input]),
      );
      return {
        text: `${tab.name}!${areaName(area)} of "${book.title}". Open ${sheetUrl(ctx, book.id)}`,
        data: { tabs, range: areaName(area), rows, formulas },
      };
    },
  }),
  defineTool({
    name: "create_sheet",
    title: "Create sheet",
    description:
      "Creates a spreadsheet. Each tab can start with rows of values and formulas from A1.",
    write: true,
    input: z.object({
      title: z.string().trim().min(1).max(200),
      tabs: z
        .array(
          z.object({
            name: z.string().trim().min(1).max(80),
            rows: rowsSchema.optional(),
          }),
        )
        .max(50)
        .optional(),
    }),
    run: async (ctx, input) => {
      const tabs = [];
      for (const item of input.tabs ?? []) {
        const cells = rowsToCells(item.rows ?? [], 0, 0);
        if (typeof cells === "string") return fail(cells);
        tabs.push({ name: item.name, cells });
      }
      const created = await createWorkbook(ctx.db, ctx.actor, {
        title: input.title,
        tabs,
      });
      return {
        text: `Created "${input.title}". Open ${sheetUrl(ctx, created.id)}`,
        data: { id: created.id },
      };
    },
  }),
  defineTool({
    name: "write_cells",
    title: "Write cells",
    description:
      "Writes rows of cells into a tab, starting at a cell (default A1), or single cells by address. Formulas start with \"=\" and use A1 references; another tab is Name!A1 or 'Tab name'!A1.",
    write: true,
    input: z.object({
      sheet: sheetRef,
      tab: tabRef,
      start: z
        .string()
        .optional()
        .describe("The top left cell of rows, like B2. Default A1."),
      rows: rowsSchema.optional(),
      cells: z
        .record(
          z.string(),
          z.union([z.string(), z.number(), z.boolean(), z.null()]),
        )
        .optional()
        .describe('Single cells by address, like {"B7": "=SUM(B2:B6)"}.'),
    }),
    run: async (ctx, input) => {
      if (!input.rows && !input.cells) return fail("Give rows or cells.");
      const loaded = await loadSheet(ctx, input.sheet, input.tab);
      if ("error" in loaded) return fail(loaded.error!);
      const start = parseCellName(input.start ?? "A1");
      if (!start) return fail("Give start like B2.");
      const fromRows = rowsToCells(input.rows ?? [], start.row, start.col);
      if (typeof fromRows === "string") return fail(fromRows);
      const single: CellInput[] = [];
      for (const [address, value] of Object.entries(input.cells ?? {})) {
        const at = parseCellName(address);
        if (!at)
          return fail(`"${address}" is not a cell. Use addresses like B7.`);
        single.push({ ...at, input: cellText(value) });
      }
      // Keep the cell's format on rewrite.
      const formats = new Map(
        loaded.tab.cells.map((item) => [
          `${item.row}:${item.col}`,
          formatOf(item),
        ]),
      );
      const cells = [...fromRows, ...single].map((item) => ({
        ...item,
        ...formats.get(`${item.row}:${item.col}`),
      }));
      await setCells(ctx.db, ctx.actor, loaded.tab.id, cells);
      return {
        text: `Wrote ${cells.length} cell${cells.length === 1 ? "" : "s"} in ${loaded.tab.name}. Open ${sheetUrl(ctx, loaded.book.id)}`,
      };
    },
  }),
  defineTool({
    name: "clear_range",
    title: "Clear range",
    description: "Empties the cells of a range and removes their format.",
    write: true,
    input: z.object({
      sheet: sheetRef,
      tab: tabRef,
      range: z.string().describe("Like A2:D40."),
    }),
    run: async (ctx, input) => {
      const loaded = await loadSheet(ctx, input.sheet, input.tab);
      if ("error" in loaded) return fail(loaded.error!);
      const area = parseArea(input.range);
      if (!area) return fail("Give range like A2:D40.");
      const cells = loaded.tab.cells
        .filter(
          (item) =>
            item.row >= area.top &&
            item.row <= area.bottom &&
            item.col >= area.left &&
            item.col <= area.right,
        )
        .map((item) => ({
          row: item.row,
          col: item.col,
          input: "",
          ...PLAIN,
        }));
      await setCells(ctx.db, ctx.actor, loaded.tab.id, cells);
      return {
        text: `Cleared ${cells.length} cell${cells.length === 1 ? "" : "s"}.`,
      };
    },
  }),
  defineTool({
    name: "format_range",
    title: "Format range",
    description:
      "Sets how the cells of a range look: bold, italic, alignment, number format and fill colour. Leave out what should stay. null removes a setting.",
    write: true,
    input: z.object({
      sheet: sheetRef,
      tab: tabRef,
      range: z.string().describe("Like A2:D40, or one cell like B7."),
      bold: z.boolean().optional(),
      italic: z.boolean().optional(),
      align: z.enum(ALIGNS).nullable().optional(),
      numberFormat: z
        .enum(NUMBER_FORMATS)
        .nullable()
        .optional()
        .describe(
          'Numbers only. "number" is 1 234.50, "percent" is 12.50% for 0.125, "euro" is 1 234.50 €.',
        ),
      fill: z.enum(FILLS).nullable().optional(),
    }),
    run: async (ctx, input) => {
      const loaded = await loadSheet(ctx, input.sheet, input.tab);
      if ("error" in loaded) return fail(loaded.error!);
      const area = parseArea(input.range);
      if (!area) return fail("Give range like A2:D40.");
      const size = (area.bottom - area.top + 1) * (area.right - area.left + 1);
      if (size > 100_000) return fail("Format at most 100 000 cells at once.");
      const { sheet: _sheet, tab: _tab, range: _range, ...patch } = input;
      const byKey = new Map(
        loaded.tab.cells.map((item) => [`${item.row}:${item.col}`, item]),
      );
      const cells: CellInput[] = [];
      for (let row = area.top; row <= area.bottom; row++)
        for (let col = area.left; col <= area.right; col++) {
          const old = byKey.get(`${row}:${col}`);
          cells.push({
            row,
            col,
            input: old?.input ?? "",
            ...formatOf(old),
            ...patch,
          });
        }
      await setCells(ctx.db, ctx.actor, loaded.tab.id, cells);
      return {
        text: `Formatted ${input.range}. Open ${sheetUrl(ctx, loaded.book.id)}`,
      };
    },
  }),
  defineTool({
    name: "add_tab",
    title: "Add tab",
    description:
      "Adds a tab at the end of a sheet, with optional rows from A1.",
    write: true,
    input: z.object({
      sheet: sheetRef,
      name: z.string().trim().min(1).max(80),
      rows: rowsSchema.optional(),
    }),
    run: async (ctx, input) => {
      const found = await findSheet(ctx, input.sheet);
      if (!found) return fail(`No sheet "${input.sheet}". Call list_sheets.`);
      const cells = rowsToCells(input.rows ?? [], 0, 0);
      if (typeof cells === "string") return fail(cells);
      const made = await addTab(ctx.db, ctx.actor, found.id, {
        name: input.name,
        cells,
      });
      return {
        text: `Added the tab "${made.name}". Open ${sheetUrl(ctx, found.id)}`,
      };
    },
  }),
  defineTool({
    name: "insert_or_delete_lines",
    title: "Insert or delete rows or columns",
    description:
      "Inserts or deletes rows or columns in a tab. Formulas in every tab keep pointing at the same cells; references to deleted cells become #REF!.",
    write: true,
    input: z.object({
      sheet: sheetRef,
      tab: tabRef,
      action: z.enum(["insert", "delete"]),
      at: z
        .string()
        .describe(
          'A row number like "5" or a column letter like "C". Inserts go before it.',
        ),
      count: z.number().int().min(1).max(1000).default(1),
    }),
    run: async (ctx, input) => {
      const loaded = await loadSheet(ctx, input.sheet, input.tab);
      if ("error" in loaded) return fail(loaded.error!);
      const isRow = /^\d+$/.test(input.at.trim());
      const at = isRow ? Number(input.at) - 1 : colIndex(input.at.trim());
      if (at < 0)
        return fail('Give at as a row number like "5" or a column like "C".');
      const count = input.action === "insert" ? input.count : -input.count;
      await editLines(ctx.db, ctx.actor, loaded.tab.id, {
        axis: isRow ? "row" : "col",
        at,
        count,
      });
      return { text: `Done. Open ${sheetUrl(ctx, loaded.book.id)}` };
    },
  }),
];
