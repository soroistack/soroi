const BYTE_ORDER_MARK = 0xfeff;

/** Reads CSV as Excel, Numbers and Google Sheets write it. The separator is found from the first line. */
export function parseCsv(text: string) {
  const source = text.charCodeAt(0) === BYTE_ORDER_MARK ? text.slice(1) : text;
  const firstLine = source.slice(0, source.search(/[\r\n]|$/));
  const separator = [",", ";", "\t"].reduce((best, item) =>
    firstLine.split(item).length > firstLine.split(best).length ? item : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell.trim());
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some(Boolean)) rows.push(row);
    row = [];
  };
  for (let at = 0; at < source.length; at++) {
    const char = source[at]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[at + 1] === '"') cell += source[++at];
      else quoted = false;
    } else if (char === '"' && !cell.trim()) {
      cell = "";
      quoted = true;
    } else if (char === separator) endCell();
    else if (char === "\n") endRow();
    else if (char !== "\r") cell += char;
  }
  endRow();
  return rows;
}

/** Excel on Windows still saves CSV in the old Baltic encoding, where "õ" is not valid UTF-8. */
export function decodeCsv(bytes: ArrayBuffer) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1257").decode(bytes);
  }
}

/** "2026-03-14", "14.03.2026" or a full ISO time. Null when it is not a date of the past. */
export function parseDate(value: string) {
  const local = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(value.trim());
  const iso = local
    ? `${local[3]}-${local[2]!.padStart(2, "0")}-${local[1]!.padStart(2, "0")}`
    : value.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) || date.getTime() > Date.now()
    ? null
    : date;
}

export const splitTags = (value: string) => [
  ...new Set(
    value
      .split(/[,;|]/)
      .map((item) => item.trim().slice(0, 40))
      .filter(Boolean),
  ),
];
