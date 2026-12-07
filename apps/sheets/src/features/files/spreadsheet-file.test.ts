import type { FileTab } from "~/features/files/spreadsheet-file";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { fromOpenFormula, toOpenFormula } from "~/features/files/ods";
import {
  dateText,
  exportBytes,
  formatOfName,
  readSpreadsheet,
  textInput,
} from "~/features/files/spreadsheet-file";

const book: FileTab[] = [
  {
    name: "Main",
    cells: [
      { row: 0, col: 0, input: "Item & co", bold: true },
      { row: 0, col: 1, input: "12.5" },
      { row: 1, col: 0, input: "'007", italic: true },
      { row: 1, col: 1, input: "=B1*2+'Other tab'!A1" },
      { row: 2, col: 0, input: "TRUE" },
      { row: 2, col: 1, input: "=SUM(B1:B2)" },
      { row: 3, col: 0, input: "two\nlines" },
      { row: 4, col: 0, input: '=IF(B1>10,"big","small")' },
    ],
  },
  { name: "Other tab", cells: [{ row: 0, col: 0, input: "3" }] },
];

const sorted = (tab: FileTab) =>
  [...tab.cells].sort((a, b) => a.row - b.row || a.col - b.col);

describe("spreadsheet files", () => {
  it.each(["xlsx", "ods"] as const)(
    "keeps tabs, formulas and styles in .%s",
    async (format) => {
      const bytes = await exportBytes(book, 0, format);
      const back = await readSpreadsheet(`Budget.${format}`, bytes);
      expect(back.title).toBe("Budget");
      expect(back.tabs.map((t) => t.name)).toEqual(["Main", "Other tab"]);
      expect(sorted(back.tabs[0]!)).toEqual(sorted(book[0]!));
      expect(back.tabs[1]!.cells).toEqual(book[1]!.cells);
    },
  );

  it("writes shown values to CSV and TSV", async () => {
    const tsv = new TextDecoder().decode(await exportBytes(book, 0, "tsv"));
    expect(tsv.startsWith("Item & co\t12.5\n007\t28\nTRUE\t40.5\n")).toBe(true);
    const back = await readSpreadsheet("bank.tsv", strToU8(tsv));
    expect(
      back.tabs[0]!.cells.find((c) => c.row === 1 && c.col === 1)?.input,
    ).toBe("28");
  });

  it("converts OpenFormula both ways", () => {
    expect(toOpenFormula("SUM(A1:B2,'My tab'!C3)&\"a,b\"")).toBe(
      "of:=SUM([.A1:.B2];['My tab'.C3])&\"a,b\"",
    );
    expect(fromOpenFormula("of:=SUM([.A1:.B2];[$'My tab'.$C$3])&\"a;b\"")).toBe(
      "=SUM(A1:B2,'My tab'!$C$3)&\"a;b\"",
    );
    expect(fromOpenFormula("of:=[Data.A1]+[.B:.B]")).toBe("=Data!A1+B:B");
  });

  it("reads shared strings, dates and cells without addresses", async () => {
    const head = '<?xml version="1.0"?>';
    const xlsx = zipSync({
      "xl/workbook.xml": strToU8(
        `${head}<workbook xmlns:r="r"><sheets><sheet name="Arved" r:id="rId1"/></sheets></workbook>`,
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        `${head}<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`,
      ),
      "xl/sharedStrings.xml": strToU8(
        `${head}<sst><si><t>Name</t></si><si><r><t>1</t></r><r><t>2</t></r></si></sst>`,
      ),
      "xl/styles.xml": strToU8(
        `${head}<styleSheet><fonts><font/><font><b/></font></fonts><cellXfs><xf/><xf numFmtId="14" fontId="1"/></cellXfs></styleSheet>`,
      ),
      "xl/worksheets/sheet1.xml": strToU8(
        `${head}<worksheet><sheetData><row r="2"><c t="s"><v>0</v></c><c s="1"><v>46363</v></c><c r="D2"><f>B2+1</f><v>46364</v></c></row><row><c t="s"><v>1</v></c></row></sheetData></worksheet>`,
      ),
    });
    const { tabs } = await readSpreadsheet("a.xlsx", xlsx);
    expect(sorted(tabs[0]!)).toEqual([
      { row: 1, col: 0, input: "Name" },
      { row: 1, col: 1, input: "2026-12-07", bold: true },
      { row: 1, col: 3, input: "=B2+1" },
      { row: 2, col: 0, input: "'12" },
    ]);
  });

  it("keeps number-like text as text and reads dates", () => {
    expect(textInput("007")).toBe("'007");
    expect(textInput("=x")).toBe("'=x");
    expect(textInput("hello")).toBe("hello");
    expect(dateText(46_363, false)).toBe("2026-12-07");
    expect(dateText(46_363.5625, true)).toBe("2026-12-07 13:30");
    expect(formatOfName("a.XLSX")).toBe("xlsx");
    expect(formatOfName("bank.txt")).toBe("csv");
  });
});
