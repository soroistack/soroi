import type { FileCell, FileTab } from "~/features/files/spreadsheet-file";
import type { XmlNode } from "~/features/files/xml";
// Excel workbooks. Writes inline strings and four styles (plain, bold, italic, both). Reads shared
// strings, formulas, bold, italic and date formats. Other formats and styles are dropped.
import type { Value } from "~/features/formulas/values";
import { strToU8, unzipSync, zipSync } from "fflate";
import {
  contentOf,
  dateText,
  numberInput,
  tabValues,
  textInput,
} from "~/features/files/spreadsheet-file";
import { escapeXml, kid, kids, parseXml } from "~/features/files/xml";
import {
  cellKey,
  cellName,
  MAX_COLS,
  MAX_ROWS,
  parseCellName,
} from "~/features/formulas/address";

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

const STYLES = `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="11"/><name val="Calibri"/></font><font><b/><i/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** Excel allows 31 characters and none of []:*?/\ in a sheet name. */
function sheetName(name: string) {
  return [...name.replace(/[[\]:*?/\\]/g, "")].slice(0, 31).join("");
}

function typed(value: Value): [string, string] {
  if (value === null) return ["", ""];
  if (typeof value === "number") return ["", `<v>${value}</v>`];
  if (typeof value === "boolean") return [' t="b"', `<v>${value ? 1 : 0}</v>`];
  if (typeof value === "string")
    return [' t="str"', `<v>${escapeXml(value)}</v>`];
  return [' t="e"', `<v>${escapeXml(value.error)}</v>`];
}

function cellXml(cell: FileCell, value: Value | undefined) {
  const s = (cell.bold ? 1 : 0) + (cell.italic ? 2 : 0);
  const at = `r="${cellName(cell.row, cell.col)}"${s ? ` s="${s}"` : ""}`;
  const content = contentOf(cell, value);
  if (content.formula !== null) {
    const [t, v] = typed(content.value);
    return `<c ${at}${t}><f>${escapeXml(content.formula)}</f>${v}</c>`;
  }
  if (typeof content.value === "string")
    return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${escapeXml(content.value)}</t></is></c>`;
  const [t, v] = typed(content.value);
  return `<c ${at}${t}>${v}</c>`;
}

export function writeXlsx(tabs: FileTab[]): Uint8Array {
  const values = tabValues(tabs);
  const files: Record<string, Uint8Array> = {};
  tabs.forEach((tab, i) => {
    const cells = tab.cells
      .filter((c) => c.input !== "" || c.bold || c.italic)
      .sort((a, b) => a.row - b.row || a.col - b.col);
    let xml = `${HEAD}<worksheet xmlns="${MAIN}"><sheetData>`;
    let row = -1;
    for (const cell of cells) {
      if (cell.row !== row) {
        if (row >= 0) xml += "</row>";
        row = cell.row;
        xml += `<row r="${row + 1}">`;
      }
      xml += cellXml(cell, values[i]!.get(cellKey(cell.row, cell.col)));
    }
    if (row >= 0) xml += "</row>";
    files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(
      `${xml}</sheetData></worksheet>`,
    );
  });
  const n = tabs.length;
  const sheets = tabs
    .map(
      (tab, i) =>
        `<sheet name="${escapeXml(sheetName(tab.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
    )
    .join("");
  const rels = tabs
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");
  const overrides = tabs
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");
  files["[Content_Types].xml"] = strToU8(
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${overrides}</Types>`,
  );
  files["_rels/.rels"] = strToU8(
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  files["xl/workbook.xml"] = strToU8(
    `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${sheets}</sheets></workbook>`,
  );
  files["xl/_rels/workbook.xml.rels"] = strToU8(
    `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}<Relationship Id="rId${n + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  );
  files["xl/styles.xml"] = strToU8(STYLES);
  return zipSync(files, { level: 6 });
}

// ---- Reading ----

type Style = { bold: boolean; italic: boolean; date: boolean; time: boolean };
const PLAIN_STYLE: Style = {
  bold: false,
  italic: false,
  date: false,
  time: false,
};

function on(node: XmlNode | undefined) {
  return (
    node !== undefined && node.attrs.val !== "0" && node.attrs.val !== "false"
  );
}

/** All `t` text under a node: joins the runs of rich text and skips phonetic hints. */
function allText(node: XmlNode): string {
  return node.children
    .map((c) => {
      if (typeof c === "string") return "";
      if (c.name === "rPh") return "";
      if (c.name === "t")
        return c.children.filter((x) => typeof x === "string").join("");
      return allText(c);
    })
    .join("");
}

function readStyles(xml: string): Style[] {
  const root = parseXml(xml);
  const fonts = kids(kid(root, "fonts") ?? root, "font").map((f) => ({
    bold: on(kid(f, "b")),
    italic: on(kid(f, "i")),
  }));
  const custom = new Map<number, string>();
  for (const f of kids(kid(root, "numFmts") ?? root, "numFmt"))
    custom.set(Number(f.attrs.numFmtId), f.attrs.formatCode ?? "");
  return kids(kid(root, "cellXfs") ?? root, "xf").map((xf) => {
    const font = fonts[Number(xf.attrs.fontId ?? 0)] ?? PLAIN_STYLE;
    const id = Number(xf.attrs.numFmtId ?? 0);
    let date = id >= 14 && id <= 17;
    let time = false;
    if (id === 22) [date, time] = [true, true];
    const code = custom.get(id);
    if (code !== undefined) {
      // Quoted text and [colour] parts are not date letters.
      const bare = code
        .replace(/"[^"]*"/g, "")
        .replace(/\[[^\]]*\]/g, "")
        .toLowerCase();
      date = /[yd]/.test(bare);
      time = date && bare.includes("h");
    }
    return { bold: font.bold, italic: font.italic, date, time };
  });
}

function readSheet(xml: string, shared: string[], styles: Style[]): FileCell[] {
  const data = kid(parseXml(xml), "sheetData");
  const out: FileCell[] = [];
  if (!data) return out;
  let nextRow = 0;
  for (const row of kids(data, "row")) {
    const r = row.attrs.r ? Number(row.attrs.r) - 1 : nextRow;
    nextRow = r + 1;
    let nextCol = 0;
    for (const c of kids(row, "c")) {
      const at = c.attrs.r ? parseCellName(c.attrs.r) : null;
      const rowAt = at?.row ?? r;
      const col = at?.col ?? nextCol;
      nextCol = col + 1;
      if (rowAt >= MAX_ROWS || col >= MAX_COLS) continue;
      const style = styles[Number(c.attrs.s ?? 0)] ?? PLAIN_STYLE;
      const vNode = kid(c, "v");
      const v = vNode ? vNode.children.join("") : "";
      const fNode = kid(c, "f");
      const formula = fNode ? fNode.children.join("").trim() : "";
      const t = c.attrs.t ?? "n";
      let input: string;
      if (formula) input = `=${formula}`;
      else if (t === "s") input = textInput(shared[Number(v)] ?? "");
      else if (t === "inlineStr") {
        const is = kid(c, "is");
        input = is ? textInput(allText(is)) : "";
      } else if (t === "str") input = textInput(v);
      else if (t === "b") input = v === "1" ? "TRUE" : "FALSE";
      else if (t === "e") input = v;
      else if (v === "" || !Number.isFinite(Number(v))) input = "";
      else
        input = style.date
          ? dateText(Number(v), style.time)
          : numberInput(Number(v));
      if (input === "" && !style.bold && !style.italic) continue;
      out.push({
        row: rowAt,
        col,
        input,
        ...(style.bold ? { bold: true } : {}),
        ...(style.italic ? { italic: true } : {}),
      });
    }
  }
  return out;
}

export function readXlsx(bytes: Uint8Array): FileTab[] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    throw new Error("This is not an Excel workbook (.xlsx).");
  }
  const decoder = new TextDecoder();
  const text = (path: string) => {
    const file = files[path];
    return file ? decoder.decode(file) : undefined;
  };
  const workbook = text("xl/workbook.xml");
  if (!workbook) throw new Error("This is not an Excel workbook (.xlsx).");
  const relsXml = text("xl/_rels/workbook.xml.rels");
  const rels = new Map<string, string>();
  if (relsXml)
    for (const r of kids(parseXml(relsXml), "Relationship"))
      rels.set(r.attrs.Id ?? "", r.attrs.Target ?? "");
  const sharedXml = text("xl/sharedStrings.xml");
  const shared = sharedXml ? kids(parseXml(sharedXml), "si").map(allText) : [];
  const stylesXml = text("xl/styles.xml");
  const styles = stylesXml ? readStyles(stylesXml) : [];
  const tabs: FileTab[] = [];
  for (const sheet of kids(
    kid(parseXml(workbook), "sheets") ?? parseXml(workbook),
    "sheet",
  )) {
    const target = rels.get(sheet.attrs.id ?? "");
    if (!target) continue;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
    const xml = text(path);
    // Chart sheets and missing parts are skipped.
    if (!xml || !xml.includes("sheetData")) continue;
    tabs.push({
      name: sheet.attrs.name ?? "Sheet",
      cells: readSheet(xml, shared, styles),
    });
  }
  return tabs;
}
