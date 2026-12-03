import { describe, expect, it } from "vitest";
import {
  guessSeparator,
  parseDelimited,
  writeDelimited,
} from "~/features/csv/delimited";

describe("delimited text", () => {
  it("reads quotes, separators and line breaks inside fields", () => {
    expect(
      parseDelimited('a,"b,c","say ""hi"""\r\n1,"two\nlines",\n', ","),
    ).toEqual([
      ["a", "b,c", 'say "hi"'],
      ["1", "two\nlines", ""],
    ]);
  });

  it("reads what Excel puts on the clipboard", () => {
    expect(parseDelimited("1\t2\n3\t\n", "\t")).toEqual([
      ["1", "2"],
      ["3", ""],
    ]);
    expect(parseDelimited("", "\t")).toEqual([]);
  });

  it("writes text that reads back the same", () => {
    const rows = [["plain", "with,comma", 'a "quote"', "two\nlines"]];
    expect(parseDelimited(writeDelimited(rows, ","), ",")).toEqual(rows);
  });

  it("guesses the separator of European CSV files", () => {
    expect(guessSeparator("Nimi;Summa\nRent;500")).toBe(";");
    expect(guessSeparator("a,b,c")).toBe(",");
  });
});
