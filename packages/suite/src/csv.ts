export type CsvFile = { headers: string[]; rows: string[][] };

const BYTE_ORDER_MARK = 0xfeff;

/**
 * Reads an export file: the first row holds the headers. Knows quoted fields with separators, quotes
 * and line breaks inside. The separator is the one that splits the first line most often.
 */
export function readCsv(text: string): CsvFile {
  const body = text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text;
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const separator = [",", ";", "\t"].reduce((best, next) =>
    firstLine.split(next).length > firstLine.split(best).length ? next : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let at = 0; at < body.length; at++) {
    const char = body[at]!;
    if (quoted) {
      if (char !== '"') field += char;
      else if (body[at + 1] === '"') {
        field += '"';
        at++;
      } else quoted = false;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === separator) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && body[at + 1] === "\n") at++;
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += char;
  }
  if (field !== "" || row.length > 0) rows.push([...row, field]);
  const [headers = [], ...rest] = rows;
  return {
    headers: headers.map((header) => header.trim()),
    rows: rest.filter((cells) => cells.some((cell) => cell.trim() !== "")),
  };
}
