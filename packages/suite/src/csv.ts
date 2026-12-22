export type CsvFile = { headers: string[]; rows: string[][] };

const BYTE_ORDER_MARK = 0xfeff;

/**
 * Reads an export file: the first row holds the headers. Knows quoted fields with separators, quotes
 * and line breaks inside. The separator is the one that splits the first line most often.
 * Throws when a quote is out of place: every row after it would be read wrong.
 */
export function readCsv(text: string): CsvFile {
  // Postgres takes no NUL characters.
  const body = (text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text).replaceAll("\0", "");
  const firstLine = body.split(/\r?\n/, 1)[0] ?? "";
  const separator = [",", ";", "\t"].reduce((best, next) =>
    firstLine.split(next).length > firstLine.split(best).length ? next : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let quotedRow = 0;
  const damaged = () => new Error(`The file is damaged: a quote in row ${quotedRow} is out of place.`);
  for (let at = 0; at < body.length; at++) {
    const char = body[at]!;
    if (quoted) {
      if (char !== '"') field += char;
      else if (body[at + 1] === '"') {
        field += '"';
        at++;
      } else {
        quoted = false;
        if (![separator, "\n", "\r", undefined].includes(body[at + 1])) throw damaged();
      }
    } else if (char === '"' && field === "") {
      quoted = true;
      quotedRow = rows.length + 1;
    } else if (char === separator) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && body[at + 1] === "\n") at++;
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += char;
  }
  if (quoted) throw damaged();
  if (field !== "" || row.length > 0) rows.push([...row, field]);
  const [headers = [], ...rest] = rows;
  return {
    headers: headers.map((header) => header.trim()),
    rows: rest.filter((cells) => cells.some((cell) => cell.trim() !== "")),
  };
}
