import type { PDFFont, PDFPage } from "pdf-lib";
import type { HoursReport } from "~/features/report/server/service";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { decimalHours } from "~/features/clock/duration";
import { formatRange } from "~/features/clock/zone";

// The standard PDF fonts only know the WinAnsi characters. Others become "?".
function winAnsi(text: string) {
  return text.replace(/[^ -~ -ÿŒœŠšŸŽžƒˆ˜–—‘-‚“-„†-•…‰‹›€™]/g, "?");
}

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const ink = rgb(0.13, 0.15, 0.22);
const muted = rgb(0.42, 0.45, 0.52);
const rule = rgb(0.85, 0.86, 0.89);

type Pen = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  regular: PDFFont;
  bold: PDFFont;
};

function nextLine(pen: Pen, height: number) {
  if (pen.y - height < MARGIN) {
    pen.page = pen.doc.addPage([A4.width, A4.height]);
    pen.y = A4.height - MARGIN;
  }
  pen.y -= height;
}

function text(
  pen: Pen,
  value: string,
  x: number,
  options: { size?: number; bold?: boolean; color?: typeof ink } = {},
) {
  pen.page.drawText(winAnsi(value), {
    x,
    y: pen.y,
    size: options.size ?? 10,
    font: options.bold ? pen.bold : pen.regular,
    color: options.color ?? ink,
  });
}

function rightText(
  pen: Pen,
  value: string,
  right: number,
  options: { size?: number; bold?: boolean } = {},
) {
  const font = options.bold ? pen.bold : pen.regular;
  const width = font.widthOfTextAtSize(winAnsi(value), options.size ?? 10);
  text(pen, value, right - width, options);
}

function fit(font: PDFFont, value: string, size: number, width: number) {
  let out = winAnsi(value);
  if (font.widthOfTextAtSize(out, size) <= width) return out;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > width) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function table(
  pen: Pen,
  heading: [string, string],
  items: { name: string; ms: number }[],
  totalMs: number,
) {
  const right = A4.width - MARGIN;
  nextLine(pen, 28);
  text(pen, heading[0], MARGIN, { bold: true, color: muted, size: 9 });
  rightText(pen, heading[1], right, { bold: true, size: 9 });
  for (const item of items) {
    nextLine(pen, 20);
    pen.page.drawLine({
      start: { x: MARGIN, y: pen.y + 14 },
      end: { x: right, y: pen.y + 14 },
      thickness: 0.5,
      color: rule,
    });
    text(pen, fit(pen.regular, item.name, 10, right - MARGIN - 80), MARGIN);
    rightText(pen, decimalHours(item.ms), right);
  }
  nextLine(pen, 22);
  pen.page.drawLine({
    start: { x: MARGIN, y: pen.y + 15 },
    end: { x: right, y: pen.y + 15 },
    thickness: 1,
    color: ink,
  });
  text(pen, "Total", MARGIN, { bold: true });
  rightText(pen, decimalHours(totalMs), right, { bold: true });
}

// A one-page summary to attach to an invoice: hours per project, then per person.
export async function reportPdf(report: HoursReport, workspace: string) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Hours for ${winAnsi(report.client.name)}`);
  doc.setProducer("Soroi Time");
  const pen: Pen = {
    doc,
    page: doc.addPage([A4.width, A4.height]),
    y: A4.height - MARGIN,
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  nextLine(pen, 10);
  text(pen, workspace, MARGIN, { color: muted, size: 9 });
  nextLine(pen, 28);
  text(pen, `Hours for ${report.client.name}`, MARGIN, {
    bold: true,
    size: 18,
  });
  nextLine(pen, 18);
  text(pen, formatRange(report.from, report.to), MARGIN, { color: muted });
  table(pen, ["Project", "Hours"], report.projects, report.totalMs);
  if (report.people.length > 1) {
    nextLine(pen, 12);
    table(pen, ["Person", "Hours"], report.people, report.totalMs);
  }
  return doc.save();
}
