import { keySchema } from "~/features/translations/translations";

// A column's language code, or "" to skip it. The first column is always the key.
export type PasteColumns = string[];

export interface PastedRows {
  rows: string[][];
  columns: PasteColumns;
  // True when the first line named the columns and is not a key.
  header: boolean;
}

function delimiterOf(text: string) {
  const line = text.split("\n").find((item) => item.trim() !== "") ?? "";
  if (line.includes("\t")) return "\t";
  if (line.includes(";") && !line.includes(",")) return ";";
  return ",";
}

// Reads rows copied from a spreadsheet (tabs) or a CSV file (commas or semicolons).
// Quoted cells may hold the delimiter, new lines and "" for a quote, like Excel and Google Sheets write them.
export function parseTable(text: string) {
  const delimiter = delimiterOf(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let i = 0;
  const source = text.replace(/\r\n?/g, "\n");
  while (i < source.length) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i += 2;
        continue;
      }
      if (char === '"') quoted = false;
      else cell += char;
      i++;
      continue;
    }
    if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
    i++;
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((item) => item.some((value) => value.trim() !== ""));
}

function localeOf(
  name: string,
  locales: { code: string; name: string }[],
): string | null {
  const value = name.trim().toLowerCase();
  const found = locales.find(
    (locale) =>
      locale.code.toLowerCase() === value ||
      locale.name.toLowerCase() === value,
  );
  return found ? found.code : null;
}

// A first line like "key, et, en" names the columns. Without one, the columns follow the project's languages in order.
export function readPaste(
  text: string,
  locales: { code: string; name: string }[],
): PastedRows {
  const rows = parseTable(text);
  const first = rows[0] ?? [];
  const named = first.slice(1).map((cell) => localeOf(cell, locales));
  const header =
    /^(key|keys|id)$/i.test(first[0]?.trim() ?? "") ||
    (named.length > 0 && named.every((code) => code !== null));
  const width = Math.max(1, ...rows.map((row) => row.length));
  const columns = Array.from({ length: width }, (_, index) => {
    if (index === 0) return "";
    if (header) return named[index - 1] ?? "";
    return locales[index - 1]?.code ?? "";
  });
  return { rows: header ? rows.slice(1) : rows, columns, header };
}

// One import file per language. Empty cells mean "no text here", so they never clear a text.
export function pasteToFiles(rows: string[][], columns: PasteColumns) {
  const files = new Map<string, Record<string, string>>();
  const badKeys: string[] = [];
  for (const row of rows) {
    const key = (row[0] ?? "").trim();
    if (!keySchema.safeParse(key).success) {
      badKeys.push(key);
      continue;
    }
    columns.forEach((locale, index) => {
      const value = row[index] ?? "";
      if (index === 0 || !locale || value === "") return;
      const values = files.get(locale) ?? {};
      values[key] = value;
      files.set(locale, values);
    });
  }
  return {
    files: [...files].map(([locale, values]) => ({ locale, values })),
    badKeys,
  };
}
