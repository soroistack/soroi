// CSV and tab-separated text, as other spreadsheets read and write it: quotes around fields
// that hold the separator, a quote or a line break, and "" for a quote inside.

export function parseDelimited(
  text: string,
  separator: "," | "\t" | ";",
): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let at = 0;
  // A trailing line break does not start an empty row.
  const body = text.replace(/\r?\n$/, "");
  while (at < body.length) {
    const char = body[at]!;
    if (quoted) {
      if (char === '"' && body[at + 1] === '"') {
        field += '"';
        at += 2;
        continue;
      }
      if (char === '"') quoted = false;
      else field += char;
      at++;
      continue;
    }
    if (char === '"' && field === "") {
      quoted = true;
    } else if (char === separator) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (char === "\r" && body[at + 1] === "\n") at++;
    } else {
      field += char;
    }
    at++;
  }
  if (body.length > 0 || rows.length === 0) {
    row.push(field);
    rows.push(row);
  }
  return body === "" ? [] : rows;
}

/** The likely separator of a CSV file: the one that splits its first line most often. */
export function guessSeparator(text: string): "," | ";" | "\t" {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const counts = ([",", ";", "\t"] as const).map(
    (sep) => [sep, first.split(sep).length] as const,
  );
  return counts.reduce((best, item) => (item[1] > best[1] ? item : best))[0];
}

export function writeDelimited(rows: string[][], separator: "," | "\t") {
  const quote = (field: string) =>
    field.includes(separator) || /["\r\n]/.test(field)
      ? `"${field.replaceAll('"', '""')}"`
      : field;
  return rows.map((row) => row.map(quote).join(separator)).join("\n");
}
