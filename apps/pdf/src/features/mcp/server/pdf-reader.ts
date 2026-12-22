import type { Rect } from "~/features/editing/edit-plan";
import type { Measure } from "~/features/editing/page-text";
import {
  PDFDocument,
  StandardFonts,
  PDFCheckBox,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from "pdf-lib";
import { getDocumentProxy } from "unpdf";
import { loadForEdit } from "~/features/editing/apply-edits";
import { findText, pageText, textItems } from "~/features/editing/page-text";

// Reads PDFs on the server with pdf.js (through unpdf), for the MCP tools.

type Proxy = Awaited<ReturnType<typeof getDocumentProxy>>;

export async function openReader(bytes: Uint8Array) {
  // pdf.js takes over the buffer it gets, so it gets a copy.
  return getDocumentProxy(bytes.slice());
}

/** Frees the worker and the memory of a document from `openReader`. */
export function closeReader(doc: Proxy) {
  return doc.loadingTask.destroy();
}

export type PageReading = {
  page: number;
  text: string;
  notes: string[];
};

/** The text and the notes of pages `from` to `to`, 1-based. Stops before `maxChars` are reached. */
export async function readPages(
  doc: Proxy,
  from: number,
  to: number,
  maxChars: number,
) {
  const pages: PageReading[] = [];
  let used = 0;
  for (let number = from; number <= to; number += 1) {
    const page = await doc.getPage(number);
    const text = pageText(textItems(await page.getTextContent()));
    const annotations = (await page.getAnnotations()) as {
      subtype?: string;
      contentsObj?: { str?: string };
    }[];
    const notes = annotations
      .filter((row) => row.subtype === "Text" || row.subtype === "FreeText")
      .map((row) => row.contentsObj?.str ?? "")
      .filter(Boolean);
    if (pages.length > 0 && used + text.length > maxChars) break;
    used += text.length;
    pages.push({ page: number, text, notes });
  }
  return pages;
}

let helvetica: Promise<Measure> | null = null;

// Helvetica's widths, so a highlight covers the words it found and not just about them.
function measure() {
  helvetica ??= PDFDocument.create()
    .then((doc) => doc.embedFont(StandardFonts.Helvetica))
    .then((font) => (text: string) => {
      try {
        return font.widthOfTextAtSize(text, 100);
      } catch {
        return text.length * 55;
      }
    });
  return helvetica;
}

/** The boxes of each match of `query` on a page, 1-based, in PDF space. */
export async function findOnPage(
  doc: Proxy,
  number: number,
  query: string,
): Promise<Rect[][]> {
  const page = await doc.getPage(number);
  return findText(
    textItems(await page.getTextContent()),
    query,
    await measure(),
  );
}

/**
 * A point given from the top-left corner of the page as it shows, in points, into PDF space.
 * Also returns the page's rotation, so added text stays upright.
 */
export async function pointOnPage(
  doc: Proxy,
  number: number,
  x: number,
  y: number,
) {
  const page = await doc.getPage(number);
  const viewport = page.getViewport({ scale: 1 });
  const [pdfX, pdfY] = viewport.convertToPdfPoint(x, y) as [number, number];
  return {
    x: pdfX,
    y: pdfY,
    rotate: page.rotate,
    width: viewport.width,
    height: viewport.height,
  };
}

export type FormField = {
  name: string;
  type: "text" | "checkbox" | "radio" | "dropdown" | "list" | "other";
  value: string | boolean | string[];
  options?: string[];
  readOnly: boolean;
};

/** The fillable fields of a PDF, with their values now. */
export async function formFields(bytes: Uint8Array): Promise<FormField[]> {
  const doc = await loadForEdit(bytes);
  return doc
    .getForm()
    .getFields()
    .map((field) => {
      const base = { name: field.getName(), readOnly: field.isReadOnly() };
      if (field instanceof PDFTextField)
        return { ...base, type: "text" as const, value: field.getText() ?? "" };
      if (field instanceof PDFCheckBox)
        return { ...base, type: "checkbox" as const, value: field.isChecked() };
      if (field instanceof PDFRadioGroup)
        return {
          ...base,
          type: "radio" as const,
          value: field.getSelected() ?? "",
          options: field.getOptions(),
        };
      if (field instanceof PDFDropdown)
        return {
          ...base,
          type: "dropdown" as const,
          value: field.getSelected(),
          options: field.getOptions(),
        };
      if (field instanceof PDFOptionList)
        return {
          ...base,
          type: "list" as const,
          value: field.getSelected(),
          options: field.getOptions(),
        };
      return { ...base, type: "other" as const, value: "" };
    });
}
