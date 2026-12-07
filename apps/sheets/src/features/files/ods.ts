import type { FileCell, FileTab } from "~/features/files/spreadsheet-file";
import type { XmlNode } from "~/features/files/xml";
// OpenDocument spreadsheets (LibreOffice, Collabora). Formulas are OpenFormula: `of:=SUM([.A1:.B2];1)`
// there, `=SUM(A1:B2,1)` here. Reads and writes values, formulas, bold and italic.
import type { Value } from "~/features/formulas/values";
import { strToU8, unzipSync, zipSync } from "fflate";
import {
  contentOf,
  numberInput,
  tabValues,
  textInput,
} from "~/features/files/spreadsheet-file";
import { descendants, escapeXml, kids, parseXml } from "~/features/files/xml";
import { cellKey, MAX_COLS, MAX_ROWS } from "~/features/formulas/address";
import { pointText, sheetPrefix } from "~/features/formulas/refs";
import { tokenize } from "~/features/formulas/tokens";
import { displayValue } from "~/features/formulas/values";

const MIME = "application/vnd.oasis.opendocument.spreadsheet";
const NS =
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:of="urn:oasis:names:tc:opendocument:xmlns:of:1.2" office:version="1.3"';

/** `SUM(A1:B2,'My tab'!C3)` as OpenFormula: `of:=SUM([.A1:.B2];['My tab'.C3])`. */
export function toOpenFormula(formula: string) {
  let tokens;
  try {
    tokens = tokenize(formula);
  } catch {
    return `of:=${formula}`;
  }
  let out = "of:=";
  let at = 0;
  for (const token of tokens) {
    let text: string;
    if (token.kind === "ref") {
      const sheet =
        token.sheet === null ? "" : `'${token.sheet.replaceAll("'", "''")}'`;
      const end = token.end ? `:.${pointText(token.end)}` : "";
      text = `[${sheet}.${pointText(token.start)}${end}]`;
    } else if (token.kind === "op" && token.op === ",") text = ";";
    else continue;
    out += formula.slice(at, token.from) + text;
    at = token.to;
  }
  return out + formula.slice(at);
}

/** One end of an OpenFormula reference: `$'My tab'.$A$1` -> ["My tab", "$A$1"]. */
function odsPoint(raw: string): [string | null, string] {
  const p = raw.startsWith("$") ? raw.slice(1) : raw;
  if (p.startsWith("'")) {
    let name = "";
    let i = 1;
    for (; i < p.length; i++) {
      if (p[i] === "'") {
        if (p[i + 1] === "'") {
          name += "'";
          i++;
          continue;
        }
        break;
      }
      name += p[i];
    }
    return [name, p.slice(i + 1).replace(/^\./, "")];
  }
  const dot = p.lastIndexOf(".");
  if (dot < 0) return [null, p];
  return [dot === 0 ? null : p.slice(0, dot), p.slice(dot + 1)];
}

/** Splits on `:` outside quotes. */
function splitRange(text: string) {
  const parts = [""];
  let quoted = false;
  for (const c of text) {
    if (c === "'") quoted = !quoted;
    if (c === ":" && !quoted) parts.push("");
    else parts[parts.length - 1] += c;
  }
  return parts;
}

/** OpenFormula back to a formula here. `of:=SUM([.A1:.B2];1)` -> `=SUM(A1:B2,1)`. */
export function fromOpenFormula(f: string) {
  const colon = f.indexOf(":");
  let body =
    colon > 0 && !/[=([]/.test(f.slice(0, colon)) ? f.slice(colon + 1) : f;
  if (body.startsWith("=")) body = body.slice(1);
  let out = "=";
  let i = 0;
  while (i < body.length) {
    const c = body[i]!;
    if (c === '"') {
      const start = i++;
      while (i < body.length) {
        if (body[i] === '"') {
          if (body[i + 1] === '"') {
            i += 2;
            continue;
          }
          break;
        }
        i++;
      }
      out += body.slice(start, i + 1);
      i++;
      continue;
    }
    if (c === "[") {
      const start = i + 1;
      let quoted = false;
      while (i < body.length && (body[i] !== "]" || quoted)) {
        if (body[i] === "'") quoted = !quoted;
        i++;
      }
      const parts = splitRange(body.slice(start, i));
      const [sheet, first] = odsPoint(parts[0]!);
      out += (sheet === null ? "" : sheetPrefix(sheet)) + first;
      for (const p of parts.slice(1)) out += `:${odsPoint(p)[1]}`;
      i++;
      continue;
    }
    out += c === ";" ? "," : c;
    i++;
  }
  return out;
}

function valueAttrs(value: Value) {
  if (typeof value === "number")
    return ` office:value-type="float" office:value="${value}"`;
  if (typeof value === "boolean")
    return ` office:value-type="boolean" office:boolean-value="${value}"`;
  if (typeof value === "string")
    return ` office:value-type="string" office:string-value="${escapeXml(value)}"`;
  return "";
}

function paragraphs(text: string) {
  return text
    .split("\n")
    .map((line) => `<text:p>${escapeXml(line)}</text:p>`)
    .join("");
}

function cellXml(cell: FileCell, value: Value | undefined) {
  const style =
    cell.bold && cell.italic
      ? ' table:style-name="ceBI"'
      : cell.bold
        ? ' table:style-name="ceB"'
        : cell.italic
          ? ' table:style-name="ceI"'
          : "";
  const content = contentOf(cell, value);
  if (content.formula !== null)
    return `<table:table-cell${style} table:formula="${escapeXml(toOpenFormula(content.formula))}"${valueAttrs(content.value)}>${paragraphs(displayValue(content.value))}</table:table-cell>`;
  if (content.value === null) return `<table:table-cell${style}/>`;
  const attrs =
    typeof content.value === "string"
      ? ' office:value-type="string"'
      : valueAttrs(content.value);
  return `<table:table-cell${style}${attrs}>${paragraphs(displayValue(content.value))}</table:table-cell>`;
}

export function writeOds(tabs: FileTab[]): Uint8Array {
  const values = tabValues(tabs);
  let body = "";
  tabs.forEach((tab, i) => {
    body += `<table:table table:name="${escapeXml(tab.name)}">`;
    const rows = new Map<number, FileCell[]>();
    for (const cell of tab.cells)
      rows.set(cell.row, [...(rows.get(cell.row) ?? []), cell]);
    let nextRow = 0;
    for (const r of [...rows.keys()].sort((a, b) => a - b)) {
      if (r > nextRow)
        body += `<table:table-row table:number-rows-repeated="${r - nextRow}"><table:table-cell/></table:table-row>`;
      body += "<table:table-row>";
      let nextCol = 0;
      for (const cell of rows.get(r)!.sort((a, b) => a.col - b.col)) {
        if (cell.col > nextCol)
          body += `<table:table-cell table:number-columns-repeated="${cell.col - nextCol}"/>`;
        body += cellXml(cell, values[i]!.get(cellKey(cell.row, cell.col)));
        nextCol = cell.col + 1;
      }
      body += "</table:table-row>";
      nextRow = r + 1;
    }
    if (nextRow === 0)
      body += "<table:table-row><table:table-cell/></table:table-row>";
    body += "</table:table>";
  });
  const content = `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-content ${NS}><office:automatic-styles><style:style style:name="ceB" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="ceI" style:family="table-cell"><style:text-properties fo:font-style="italic"/></style:style><style:style style:name="ceBI" style:family="table-cell"><style:text-properties fo:font-weight="bold" fo:font-style="italic"/></style:style></office:automatic-styles><office:body><office:spreadsheet>${body}</office:spreadsheet></office:body></office:document-content>`;
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3"><manifest:file-entry manifest:full-path="/" manifest:media-type="${MIME}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  // OpenDocument wants the mimetype entry first and not compressed.
  return zipSync({
    mimetype: [strToU8(MIME), { level: 0 }],
    "META-INF/manifest.xml": strToU8(manifest),
    "content.xml": strToU8(content),
  });
}

// ---- Reading ----

/** The text of a `text:p`, with `text:s` spaces, tabs and line breaks. */
function paraText(node: XmlNode): string {
  return node.children
    .map((c) => {
      if (typeof c === "string") return c;
      if (c.name === "s") return " ".repeat(Number(c.attrs.c ?? 1) || 1);
      if (c.name === "tab") return "\t";
      if (c.name === "line-break") return "\n";
      if (c.name === "annotation") return "";
      return paraText(c);
    })
    .join("");
}

/** Rows of a table in order, also inside header and group wrappers. */
function rowsOf(node: XmlNode, out: XmlNode[] = []) {
  for (const c of node.children) {
    if (typeof c === "string") continue;
    if (c.name === "table-row") out.push(c);
    else if (
      ["table-header-rows", "table-rows", "table-row-group"].includes(c.name)
    )
      rowsOf(c, out);
  }
  return out;
}

function cellInput(c: XmlNode) {
  if (c.attrs.formula) return fromOpenFormula(c.attrs.formula);
  const text = kids(c, "p").map(paraText).join("\n");
  const type = c.attrs["value-type"];
  if (type === "float" || type === "percentage" || type === "currency") {
    const n = Number(c.attrs.value);
    return Number.isFinite(n) && c.attrs.value !== undefined
      ? numberInput(n)
      : text;
  }
  if (type === "boolean")
    return c.attrs["boolean-value"] === "true" ? "TRUE" : "FALSE";
  if (type === "date") {
    const d = c.attrs["date-value"];
    return d ? d.replace("T", " ").slice(0, 16) : text;
  }
  return type ? textInput(text) : text;
}

export function readOds(bytes: Uint8Array): FileTab[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("This is not an OpenDocument spreadsheet (.ods).");
  }
  const content = files["content.xml"];
  if (!content)
    throw new Error("This is not an OpenDocument spreadsheet (.ods).");
  const doc = parseXml(new TextDecoder().decode(content));
  const styles = new Map<string, { bold: boolean; italic: boolean }>();
  let spreadsheet: XmlNode | undefined;
  for (const n of descendants(doc)) {
    if (n.name === "spreadsheet") spreadsheet ??= n;
    if (n.name !== "style" || n.attrs.family !== "table-cell" || !n.attrs.name)
      continue;
    const props = kids(n, "text-properties")[0];
    const weight = props?.attrs["font-weight"] ?? "";
    const slant = props?.attrs["font-style"] ?? "";
    styles.set(n.attrs.name, {
      bold: weight === "bold" || Number(weight) >= 600,
      italic: slant === "italic" || slant === "oblique",
    });
  }
  if (!spreadsheet)
    throw new Error("This is not an OpenDocument spreadsheet (.ods).");
  return kids(spreadsheet, "table").map((table) => {
    const cells = new Map<number, FileCell>();
    let r = 0;
    for (const row of rowsOf(table)) {
      const repeat = Math.max(
        1,
        Number(row.attrs["number-rows-repeated"] ?? 1) || 1,
      );
      let c = 0;
      const found: FileCell[] = [];
      for (const cell of row.children) {
        if (typeof cell === "string") continue;
        if (cell.name !== "table-cell" && cell.name !== "covered-table-cell")
          continue;
        const span = Math.max(
          1,
          Number(cell.attrs["number-columns-repeated"] ?? 1) || 1,
        );
        const input = cellInput(cell);
        const style = styles.get(cell.attrs["style-name"] ?? "");
        if (input !== "")
          for (let k = 0; k < Math.min(span, MAX_COLS - c); k++)
            found.push({
              row: 0,
              col: c + k,
              input,
              ...(style?.bold ? { bold: true } : {}),
              ...(style?.italic ? { italic: true } : {}),
            });
        c += span;
      }
      if (found.length > 0)
        for (let k = 0; k < Math.min(repeat, MAX_ROWS - r); k++)
          for (const cell of found)
            cells.set(cellKey(r + k, cell.col), { ...cell, row: r + k });
      r += repeat;
    }
    return { name: table.attrs.name ?? "Sheet", cells: [...cells.values()] };
  });
}
