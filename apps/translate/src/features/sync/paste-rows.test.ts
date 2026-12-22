import { describe, expect, it } from "vitest";
import {
  parseTable,
  pasteToFiles,
  readPaste,
} from "~/features/sync/paste-rows";

const locales = [
  { code: "et", name: "Estonian" },
  { code: "en", name: "English" },
  { code: "ru", name: "Russian" },
  { code: "lv", name: "Latvian" },
];

describe("parseTable", () => {
  it("reads rows copied from a spreadsheet", () => {
    expect(
      parseTable(
        "account.orders.label.buyer\tTellija\tOrdered by\tЗаказчик\tPasūtītājs\r\n" +
          "account.orders.label.quantityPcs\t%1 tk\t%1 pcs\t%1 шт.\t%1 gab.\r\n",
      ),
    ).toEqual([
      [
        "account.orders.label.buyer",
        "Tellija",
        "Ordered by",
        "Заказчик",
        "Pasūtītājs",
      ],
      [
        "account.orders.label.quantityPcs",
        "%1 tk",
        "%1 pcs",
        "%1 шт.",
        "%1 gab.",
      ],
    ]);
  });

  it("reads CSV with quoted cells", () => {
    expect(
      parseTable('a.b,"Tere, maailm","Say ""hi""\nagain"\n\nc.d,x,y'),
    ).toEqual([
      ["a.b", "Tere, maailm", 'Say "hi"\nagain'],
      ["c.d", "x", "y"],
    ]);
  });

  it("reads semicolon CSV", () => {
    expect(parseTable("a.b;Tere;Hello")).toEqual([["a.b", "Tere", "Hello"]]);
  });
});

describe("readPaste", () => {
  it("follows the project's languages without a header", () => {
    const paste = readPaste("a.b\tTere\tHello\tПривет\tSveiki", locales);
    expect(paste.header).toBe(false);
    expect(paste.columns).toEqual(["", "et", "en", "ru", "lv"]);
    expect(paste.rows).toHaveLength(1);
  });

  it("reads a header with codes or names", () => {
    const paste = readPaste("key,English,et\na.b,Hello,Tere", locales);
    expect(paste.header).toBe(true);
    expect(paste.columns).toEqual(["", "en", "et"]);
    expect(paste.rows).toEqual([["a.b", "Hello", "Tere"]]);
  });

  it("skips columns past the project's languages", () => {
    expect(readPaste("a\t1\t2\t3\t4\t5", locales).columns).toEqual([
      "",
      "et",
      "en",
      "ru",
      "lv",
      "",
    ]);
  });
});

describe("pasteToFiles", () => {
  it("makes one file per language and leaves out empty cells", () => {
    const { files, badKeys } = pasteToFiles(
      [
        ["a.b", "Tere", "Hello"],
        [" c.d ", "", "Bye"],
        ["bad key", "x", "y"],
      ],
      ["", "et", "en"],
    );
    expect(files).toEqual([
      { locale: "et", values: { "a.b": "Tere" } },
      { locale: "en", values: { "a.b": "Hello", "c.d": "Bye" } },
    ]);
    expect(badKeys).toEqual(["bad key"]);
  });

  it("skips columns without a language", () => {
    expect(
      pasteToFiles([["a.b", "Tere", "Hello"]], ["", "", "en"]).files,
    ).toEqual([{ locale: "en", values: { "a.b": "Hello" } }]);
  });
});
