import type { PDFFont, PDFPage } from "pdf-lib";
import type {
  EditPlan,
  FieldValue,
  Markup,
} from "~/features/editing/edit-plan";
import {
  BlendMode,
  LineCapStyle,
  LineJoinStyle,
  PDFBool,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
  StandardFonts,
  degrees,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  rgb,
  setFillingRgbColor,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  fill,
  stroke,
} from "pdf-lib";
import {
  BASE,
  NOTE_SIZE,
  normalAngle,
  pageKey,
} from "~/features/editing/edit-plan";

export class EncryptedPdfError extends Error {
  constructor() {
    super(
      "This PDF is password-protected. Soroi PDF shows it but cannot change it.",
    );
  }
}

/** Opens a PDF for changes. Encrypted PDFs would be written back broken, so they are refused. */
export async function loadForEdit(bytes: Uint8Array | ArrayBuffer) {
  const doc = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });
  if (doc.isEncrypted) throw new EncryptedPdfError();
  return doc;
}

function color(hex: string) {
  const value = Number.parseInt(hex.replace("#", ""), 16) || 0;
  return rgb(
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  );
}

// atob runs in the browser and in Node, so the editor and the MCP tools decode alike.
function dataUrlBytes(url: string) {
  const base64 = url.slice(url.indexOf(",") + 1);
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

/** Text the standard Helvetica font can write. Other characters become "?". */
export function writableText(font: PDFFont, text: string) {
  const known = new Set(font.getCharacterSet());
  return [...text]
    .map((char) =>
      char === "\n" || known.has(char.codePointAt(0)!) ? char : "?",
    )
    .join("");
}

function setField(doc: PDFDocument, name: string, value: FieldValue) {
  const field = doc.getForm().getFieldMaybe(name);
  if (!field) return `There is no field "${name}".`;
  if (field.isReadOnly()) return `The field "${name}" is read-only.`;
  if (field instanceof PDFTextField) field.setText(String(value));
  else if (field instanceof PDFCheckBox) {
    if (value === true || value === "true" || value === "on") field.check();
    else field.uncheck();
  } else if (field instanceof PDFRadioGroup) {
    if (value === "" || value === false) field.clear();
    else field.select(String(value));
  } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
    const values = Array.isArray(value) ? value : [String(value)];
    if (values.length === 0 || values[0] === "") field.clear();
    else field.select(values);
  } else return `The field "${name}" cannot be filled in here.`;
  return null;
}

function drawNote(
  doc: PDFDocument,
  page: PDFPage,
  x: number,
  y: number,
  text: string,
) {
  // A yellow square with two lines, so viewers without their own note icon show it too.
  const icon = doc.context.formXObject(
    [
      pushGraphicsState(),
      setFillingRgbColor(1, 0.82, 0.2),
      rectangle(0, 0, NOTE_SIZE, NOTE_SIZE),
      fill(),
      setStrokingRgbColor(0.45, 0.33, 0),
      setLineWidth(1.4),
      moveTo(4, 13),
      lineTo(16, 13),
      moveTo(4, 8),
      lineTo(12, 8),
      stroke(),
      popGraphicsState(),
    ],
    { BBox: [0, 0, NOTE_SIZE, NOTE_SIZE] },
  );
  const annot = doc.context.obj({
    Type: "Annot",
    Subtype: "Text",
    Rect: [x, y, x + NOTE_SIZE, y + NOTE_SIZE],
    Contents: PDFHexString.fromText(text),
    Name: "Comment",
    C: [1, 0.82, 0.2],
    // Print, NoZoom and NoRotate, like the notes of other viewers.
    F: 28,
    M: PDFString.fromDate(new Date()),
    AP: { N: doc.context.register(icon) },
  });
  page.node.addAnnot(doc.context.register(annot));
}

async function drawMarkup(
  doc: PDFDocument,
  page: PDFPage,
  markup: Markup,
  font: () => Promise<PDFFont>,
) {
  switch (markup.kind) {
    case "highlight":
      for (const [x, y, width, height] of markup.rects)
        page.drawRectangle({
          x,
          y,
          width,
          height,
          color: color(markup.color),
          opacity: 0.4,
          blendMode: BlendMode.Multiply,
        });
      return;
    case "ink": {
      const [first, ...rest] = markup.points;
      if (!first) return;
      const tone = color(markup.color);
      page.pushOperators(
        pushGraphicsState(),
        setStrokingRgbColor(tone.red, tone.green, tone.blue),
        setLineWidth(markup.width),
        setLineCap(LineCapStyle.Round),
        setLineJoin(LineJoinStyle.Round),
        moveTo(first[0], first[1]),
        ...(rest.length ? rest : [first]).map(([x, y]) => lineTo(x, y)),
        stroke(),
        popGraphicsState(),
      );
      return;
    }
    case "text": {
      const helvetica = await font();
      const lines = writableText(helvetica, markup.text).split("\n");
      const step = markup.size * 1.2;
      const angle = (markup.rotate * Math.PI) / 180;
      lines.forEach((line, at) =>
        page.drawText(line, {
          x: markup.x + at * step * Math.sin(angle),
          y: markup.y - at * step * Math.cos(angle),
          size: markup.size,
          font: helvetica,
          color: color(markup.color),
          rotate: degrees(markup.rotate),
        }),
      );
      return;
    }
    case "note":
      drawNote(doc, page, markup.x, markup.y, markup.text);
      return;
    case "image": {
      const image = await doc.embedPng(dataUrlBytes(markup.png));
      page.drawImage(image, {
        x: markup.x,
        y: markup.y,
        width: markup.width,
        height: markup.height,
        rotate: degrees(markup.rotate),
      });
    }
  }
}

/**
 * Writes the plan into `base` and returns the problems people should know about (a field that
 * did not take its value). `sources` holds the merged PDFs by source id.
 */
export async function applyEdits(
  base: PDFDocument,
  plan: EditPlan,
  sources: Record<string, PDFDocument> = {},
) {
  const problems: string[] = [];
  for (const [name, value] of Object.entries(plan.fields)) {
    try {
      const problem = setField(base, name, value);
      if (problem) problems.push(problem);
    } catch (error) {
      problems.push(
        `"${name}": ${error instanceof Error ? error.message : "the value did not fit"}`,
      );
    }
  }

  const original = base.getPages();
  const pages = new Map<string, PDFPage>();
  original.forEach((page, index) => pages.set(pageKey(BASE, index), page));
  for (const [source, doc] of Object.entries(sources)) {
    const wanted = plan.pages.filter((ref) => ref.source === source);
    if (wanted.length === 0) continue;
    const copies = await base.copyPages(
      doc,
      wanted.map((ref) => ref.index),
    );
    wanted.forEach((ref, at) =>
      pages.set(pageKey(source, ref.index), copies[at]!),
    );
  }

  const sameOrder =
    plan.pages.length === original.length &&
    plan.pages.every((ref, at) => ref.source === BASE && ref.index === at);
  if (!sameOrder) {
    if (plan.pages.length === 0)
      throw new Error("A PDF needs at least one page.");
    for (let at = original.length - 1; at >= 0; at -= 1) base.removePage(at);
    for (const ref of plan.pages) {
      const page = pages.get(pageKey(ref.source, ref.index));
      if (!page) throw new Error(`Page ${ref.index + 1} is missing.`);
      base.addPage(page);
    }
  }

  let helvetica: Promise<PDFFont> | null = null;
  const font = () => (helvetica ??= base.embedFont(StandardFonts.Helvetica));
  const kept = new Set(plan.pages.map((ref) => pageKey(ref.source, ref.index)));
  for (const markup of plan.markups) {
    const page = pages.get(markup.page);
    // A markup on a deleted page goes with the page.
    if (!page || !kept.has(markup.page)) continue;
    await drawMarkup(base, page, markup, font);
  }

  for (const ref of plan.pages) {
    if (normalAngle(ref.rotate) === 0) continue;
    const page = pages.get(pageKey(ref.source, ref.index))!;
    page.setRotation(
      degrees(normalAngle(page.getRotation().angle + ref.rotate)),
    );
  }
  return problems;
}

/**
 * Saves the PDF. When a filled field holds text the form's font cannot draw, it saves without new
 * field appearances and asks viewers to draw them.
 */
export async function savePdf(doc: PDFDocument) {
  try {
    return await doc.save();
  } catch {
    doc.catalog
      .getOrCreateAcroForm()
      .dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
    return doc.save({ updateFieldAppearances: false });
  }
}

/** A new PDF with only the given pages of `doc`, 0-based, in that order. */
export async function extractPages(doc: PDFDocument, indexes: number[]) {
  const out = await PDFDocument.create();
  const copies = await out.copyPages(doc, indexes);
  for (const page of copies) out.addPage(page);
  return out;
}
