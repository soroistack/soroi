import type { PDFFont, PDFPage, RGB } from "pdf-lib";
import type { HoursReport } from "~/features/report/server/service";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { decimalHours } from "~/features/clock/duration";
import { formatDate, formatRange } from "~/features/clock/zone";
import { formatMoney } from "~/features/projects/money";

// The standard PDF fonts only know the WinAnsi characters. Others become "?".
function winAnsi(text: string) {
  return text.replace(/[^ -~ -ÿŒœŠšŸŽžƒˆ˜–—‘-‚“-„†-•…‰‹›€™]/g, "?");
}

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const RIGHT = A4.width - MARGIN;
const FOOTER = 40;
const ink = rgb(0.11, 0.13, 0.19);
const muted = rgb(0.43, 0.46, 0.53);
const hairline = rgb(0.89, 0.9, 0.92);
const tint = rgb(0.955, 0.962, 0.972);

// sRGB of the project colours in features/projects/project-colors.ts (OKLCH there).
const DOTS: Record<string, [number, number, number]> = {
  teal: [0.131, 0.672, 0.723],
  blue: [0.25, 0.529, 0.87],
  violet: [0.536, 0.409, 0.832],
  pink: [0.847, 0.362, 0.618],
  red: [0.869, 0.306, 0.295],
  orange: [0.881, 0.52, 0.156],
  yellow: [0.855, 0.7, 0.228],
  green: [0.33, 0.659, 0.35],
  slate: [0.457, 0.508, 0.574],
};

type Pen = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  regular: PDFFont;
  bold: PDFFont;
};

type TextOptions = { size?: number; bold?: boolean; color?: RGB };

function text(pen: Pen, value: string, x: number, options: TextOptions = {}) {
  pen.page.drawText(winAnsi(value), {
    x,
    y: pen.y,
    size: options.size ?? 10,
    font: options.bold ? pen.bold : pen.regular,
    color: options.color ?? ink,
  });
}

function width(pen: Pen, value: string, options: TextOptions = {}) {
  const font = options.bold ? pen.bold : pen.regular;
  return font.widthOfTextAtSize(winAnsi(value), options.size ?? 10);
}

function rightText(
  pen: Pen,
  value: string,
  right: number,
  options: TextOptions = {},
) {
  text(pen, value, right - width(pen, value, options), options);
}

function fit(pen: Pen, value: string, size: number, room: number) {
  let out = winAnsi(value);
  if (pen.regular.widthOfTextAtSize(out, size) <= room) return out;
  while (
    out.length > 1 &&
    pen.regular.widthOfTextAtSize(`${out}...`, size) > room
  ) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

// Moves the pen down. A new page starts when the line does not fit above the footer.
function nextLine(pen: Pen, height: number) {
  if (pen.y - height < MARGIN + FOOTER) {
    pen.page = pen.doc.addPage([A4.width, A4.height]);
    pen.y = A4.height - MARGIN;
  }
  pen.y -= height;
}

function rule(pen: Pen, y: number, color: RGB, thickness = 0.5) {
  pen.page.drawLine({
    start: { x: MARGIN, y },
    end: { x: RIGHT, y },
    thickness,
    color,
  });
}

// Key figures under the title, each on a tinted block.
function figures(pen: Pen, items: { label: string; value: string }[]) {
  const gap = 10;
  const blockWidth = (RIGHT - MARGIN - gap * (items.length - 1)) / items.length;
  const height = 54;
  nextLine(pen, height);
  items.forEach((item, index) => {
    const x = MARGIN + index * (blockWidth + gap);
    pen.page.drawRectangle({
      x,
      y: pen.y,
      width: blockWidth,
      height,
      color: tint,
    });
    pen.page.drawText(winAnsi(item.label), {
      x: x + 12,
      y: pen.y + height - 19,
      size: 8.5,
      font: pen.regular,
      color: muted,
    });
    pen.page.drawText(fit(pen, item.value, 15, blockWidth - 24), {
      x: x + 12,
      y: pen.y + 13,
      size: 15,
      font: pen.bold,
      color: ink,
    });
  });
}

type Column = { label: string; right: number };

type Row = { name: string; dot?: string | null; cells: string[] };

function table(
  pen: Pen,
  title: string,
  columns: Column[],
  rows: Row[],
  totals: string[][],
) {
  const nameRoom = Math.min(...columns.map((c) => c.right)) - MARGIN - 70;
  nextLine(pen, 40);
  pen.page.drawRectangle({
    x: MARGIN,
    y: pen.y - 7,
    width: RIGHT - MARGIN,
    height: 20,
    color: tint,
  });
  text(pen, title, MARGIN + 8, { size: 8.5, color: muted });
  for (const column of columns) {
    rightText(pen, column.label, column.right - 8, { size: 8.5, color: muted });
  }
  for (const [index, row] of rows.entries()) {
    nextLine(pen, 22);
    if (index > 0) rule(pen, pen.y + 15, hairline);
    let x = MARGIN + 8;
    if (row.dot !== undefined) {
      // Entries without a project get a hollow dot, like in the app.
      const dot = row.dot ? DOTS[row.dot] : undefined;
      pen.page.drawCircle({
        x: x + 3,
        y: pen.y + 3.5,
        size: dot ? 3 : 2.6,
        ...(dot
          ? { color: rgb(...dot) }
          : { borderColor: muted, borderWidth: 0.8 }),
      });
      x += 13;
    }
    text(pen, fit(pen, row.name, 10, nameRoom - (x - MARGIN)), x);
    row.cells.forEach((cell, i) => {
      if (cell) rightText(pen, cell, columns[i]!.right - 8);
    });
  }
  for (const [index, cells] of totals.entries()) {
    nextLine(pen, index === 0 ? 26 : 18);
    if (index === 0) rule(pen, pen.y + 17, ink, 0.75);
    if (index === 0) text(pen, "Total", MARGIN + 8, { bold: true });
    cells.forEach((cell, i) => {
      if (cell) rightText(pen, cell, columns[i]!.right - 8, { bold: true });
    });
  }
}

function footers(pen: Pen, preparedOn: string) {
  const pages = pen.doc.getPages();
  pages.forEach((page, index) => {
    const note = `Prepared with Soroi Time on ${formatDate(preparedOn, true)}`;
    page.drawText(winAnsi(note), {
      x: MARGIN,
      y: MARGIN - 8,
      size: 8,
      font: pen.regular,
      color: muted,
    });
    const count = `Page ${index + 1} of ${pages.length}`;
    page.drawText(count, {
      x: RIGHT - pen.regular.widthOfTextAtSize(count, 8),
      y: MARGIN - 8,
      size: 8,
      font: pen.regular,
      color: muted,
    });
  });
}

const money = (cents: number | null, currency: string | null) =>
  cents === null || currency === null ? "" : formatMoney(cents, currency);

// A summary to attach to an invoice: key figures, billed hours and amounts per project, then per person.
export async function reportPdf(
  report: HoursReport,
  meta: { workspace: string; preparedOn: string },
) {
  const doc = await PDFDocument.create();
  doc.setTitle(`Hours for ${winAnsi(report.client.name)}`);
  doc.setAuthor(winAnsi(meta.workspace));
  doc.setProducer("Soroi Time");
  const pen: Pen = {
    doc,
    page: doc.addPage([A4.width, A4.height]),
    y: A4.height - MARGIN,
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };

  nextLine(pen, 10);
  text(pen, meta.workspace, MARGIN, { bold: true, size: 10 });
  rightText(pen, "Hours report", RIGHT, { size: 10, color: muted });
  rule(pen, pen.y - 12, hairline);

  nextLine(pen, 52);
  text(pen, report.client.name, MARGIN, { bold: true, size: 22 });
  nextLine(pen, 20);
  text(pen, formatRange(report.from, report.to), MARGIN, {
    size: 11,
    color: muted,
  });

  nextLine(pen, 22);
  const priced = report.totals.length > 0;
  const amounts = report.totals.map((total) => ({
    label: report.totals.length > 1 ? `Amount, ${total.currency}` : "Amount",
    value: formatMoney(total.amount, total.currency),
  }));
  figures(pen, [
    { label: "Hours", value: decimalHours(report.totalBilledMs) },
    ...amounts,
    ...(amounts.length < 2
      ? [{ label: "Projects", value: String(report.projects.length) }]
      : []),
  ]);

  const projectColumns: Column[] = priced
    ? [
        { label: "Hours", right: RIGHT - 190 },
        { label: "Rate", right: RIGHT - 95 },
        { label: "Amount", right: RIGHT },
      ]
    : [{ label: "Hours", right: RIGHT }];
  table(
    pen,
    "Project",
    projectColumns,
    report.projects.map((item) => ({
      name: item.name,
      dot: item.color,
      cells: priced
        ? [
            decimalHours(item.billedMs),
            money(item.hourlyRate, item.currency),
            money(item.amount, item.currency),
          ]
        : [decimalHours(item.billedMs)],
    })),
    priced
      ? report.totals.map((total, index) => [
          index === 0 ? decimalHours(report.totalBilledMs) : "",
          "",
          formatMoney(total.amount, total.currency),
        ])
      : [[decimalHours(report.totalBilledMs)]],
  );

  if (report.people.length > 1) {
    table(
      pen,
      "Person",
      [{ label: "Hours", right: RIGHT }],
      report.people.map((person) => ({
        name: person.name,
        cells: [decimalHours(person.billedMs)],
      })),
      [[decimalHours(report.totalBilledMs)]],
    );
  }

  footers(pen, meta.preparedOn);
  return doc.save();
}
