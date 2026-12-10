import type { PDFDocument } from "pdf-lib";
import type { EditPlan, Markup, PageRef } from "~/features/editing/edit-plan";
import type { Actor, PdfRow } from "~/features/pdfs/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, ilike } from "drizzle-orm";
import { z } from "zod/v4";
import {
  applyEdits,
  extractPages,
  loadForEdit,
  savePdf,
} from "~/features/editing/apply-edits";
import {
  BASE,
  HIGHLIGHT_COLORS,
  NOTE_SIZE,
  TEXT_SIZE,
  emptyPlan,
  pageKey,
  parsePageList,
} from "~/features/editing/edit-plan";
import {
  closeReader,
  findOnPage,
  formFields,
  openReader,
  pointOnPage,
  readPages,
} from "~/features/mcp/server/pdf-reader";
import { formatBytes, pdfTitle, splitName } from "~/features/pdfs/pdf-names";
import { pdfFile } from "~/features/pdfs/server/schema";
import {
  addPdf,
  deletePdf,
  getPdf,
  isUuid,
  listPdfs,
  readPdfBytes,
  renamePdf,
  replacePdf,
} from "~/features/pdfs/server/service";

export interface ToolContext {
  db: DbOrTx;
  actor: Actor & { canWrite: boolean };
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const READ_LIMIT = 60_000;
const UPLOAD_LIMIT = 20 * 1024 * 1024;

function fail(message: string): never {
  throw new TRPCError({ code: "BAD_REQUEST", message });
}

const pdfUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;

const listed = (
  ctx: ToolContext,
  row: Pick<PdfRow, "id" | "name" | "size" | "pageCount" | "updatedAt">,
) => ({
  id: row.id,
  name: row.name,
  pages: row.pageCount,
  size: formatBytes(row.size),
  updatedAt: row.updatedAt.toISOString(),
  url: pdfUrl(ctx, row.id),
});

const pdfInput = z
  .string()
  .min(1)
  .max(255)
  .describe("The PDF id from list_pdfs, or its exact file name.");

const saveAsInput = z
  .string()
  .max(200)
  .optional()
  .describe(
    "A file name to save the result as a new PDF and keep the original. Leave out to save over the PDF.",
  );

const pagesInput = z
  .string()
  .min(1)
  .max(500)
  .describe('Page numbers from 1, like "2" or "1-3, 7".');

/** A PDF by id or by its exact name in the workspace. */
async function pdfRef(ctx: ToolContext, ref: string) {
  const value = ref.trim();
  if (isUuid(value)) return getPdf(ctx.db, ctx.actor, value);
  const rows = await ctx.db
    .select()
    .from(pdfFile)
    .where(
      and(
        eq(pdfFile.workspaceId, ctx.actor.workspaceId),
        ilike(pdfFile.name, value.replace(/[\\%_]/g, "\\$&")),
      ),
    )
    .limit(2);
  if (rows.length === 1) return rows[0]!;
  if (rows.length > 1)
    fail(`Several PDFs are called "${value}". Pass the id from list_pdfs.`);
  fail(`There is no PDF "${value}". Find it with list_pdfs.`);
}

function pages(input: string, count: number) {
  const parsed = parsePageList(input, count);
  if (typeof parsed === "string") fail(parsed);
  return parsed;
}

/** Writes `plan` into the PDF and saves it over the file or, with `saveAs`, as a new PDF. */
async function saveEdits(
  ctx: ToolContext,
  row: PdfRow,
  plan: EditPlan,
  saveAs?: string,
  sources: Record<string, PDFDocument> = {},
) {
  const doc = await loadForEdit(await readPdfBytes(row));
  const problems = await applyEdits(doc, plan, sources);
  const bytes = await savePdf(doc);
  const saved = saveAs?.trim()
    ? await addPdf(ctx.db, ctx.actor, { name: saveAs, bytes })
    : await replacePdf(ctx.db, ctx.actor, { id: row.id, bytes });
  return {
    saved,
    problems,
    summary: saveAs?.trim()
      ? `Saved as a new PDF, ${saved.name}.`
      : `Saved ${saved.name}.`,
  };
}

function result(
  ctx: ToolContext,
  done: Awaited<ReturnType<typeof saveEdits>>,
  what: string,
): ToolOutput {
  const problems = done.problems.length
    ? ` Not done: ${done.problems.join(" ")}`
    : "";
  return {
    text: `${what} ${done.summary}${problems}`,
    data: listed(ctx, done.saved),
  };
}

const listPdfsTool = defineTool({
  name: "list_pdfs",
  title: "List PDFs",
  description:
    "Lists the workspace's PDFs, newest change first, with ids, page counts and links. With query it finds PDFs by name.",
  write: false,
  input: z.object({ query: z.string().max(200).optional() }),
  async run(ctx, input) {
    const rows = await listPdfs(ctx.db, ctx.actor.workspaceId, input.query);
    return {
      text: `${rows.length} PDFs.`,
      data: { pdfs: rows.map((row) => listed(ctx, row)) },
    };
  },
});

const readPdfTool = defineTool({
  name: "read_pdf",
  title: "Read a PDF",
  description: `Returns the text of each page of a PDF, with the notes on the page. Without pages it reads from page 1 until about ${READ_LIMIT / 1000}k characters; the answer says where to go on. Scanned pages without a text layer come back empty.`,
  write: false,
  input: z.object({
    pdf: pdfInput,
    pages: z
      .string()
      .max(50)
      .optional()
      .describe('A range of pages, like "5-12". Leave out to start at page 1.'),
  }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const doc = await openReader(await readPdfBytes(row));
    try {
      const wanted = input.pages
        ? pages(input.pages, doc.numPages)
        : [0, doc.numPages - 1];
      const from = Math.min(...wanted) + 1;
      const to = Math.max(...wanted) + 1;
      const read = await readPages(doc, from, to, READ_LIMIT);
      const last = read.at(-1)?.page ?? from;
      const more = last < to ? ` Read pages ${last + 1}-${to} next.` : "";
      return {
        text: `${row.name}: pages ${from}-${last} of ${doc.numPages}.${more}`,
        data: { ...listed(ctx, row), pages: read },
      };
    } finally {
      await closeReader(doc);
    }
  },
});

const searchPdfTool = defineTool({
  name: "search_pdf",
  title: "Search a PDF",
  description:
    "Finds text in a PDF, ignoring case, and returns the pages it is on with a short excerpt of each match.",
  write: false,
  input: z.object({ pdf: pdfInput, query: z.string().min(1).max(200) }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const doc = await openReader(await readPdfBytes(row));
    try {
      const needle = input.query.trim().toLowerCase();
      const hits: { page: number; count: number; excerpts: string[] }[] = [];
      for (let number = 1; number <= doc.numPages; number += 1) {
        const [page] = await readPages(doc, number, number, Infinity);
        const text = page!.text;
        const lower = text.toLowerCase();
        const excerpts: string[] = [];
        let at = lower.indexOf(needle);
        let count = 0;
        while (at !== -1) {
          count += 1;
          if (excerpts.length < 3)
            excerpts.push(
              text
                .slice(Math.max(0, at - 60), at + needle.length + 60)
                .replace(/\s+/g, " "),
            );
          at = lower.indexOf(needle, at + needle.length);
        }
        if (count) hits.push({ page: number, count, excerpts });
      }
      return {
        text: hits.length
          ? `"${input.query}" is on ${hits.length} pages of ${row.name}.`
          : `"${input.query}" is not in the text of ${row.name}.`,
        data: { id: row.id, url: pdfUrl(ctx, row.id), hits },
      };
    } finally {
      await closeReader(doc);
    }
  },
});

const getFormTool = defineTool({
  name: "get_form",
  title: "Read a PDF form",
  description:
    "Lists the fillable fields of a PDF with their type, value and choices. Fill them with fill_form.",
  write: false,
  input: z.object({ pdf: pdfInput }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const fields = await formFields(await readPdfBytes(row));
    return {
      text: fields.length
        ? `${row.name} has ${fields.length} form fields.`
        : `${row.name} has no form fields. Add text with mark_up instead.`,
      data: { id: row.id, fields },
    };
  },
});

const fillFormTool = defineTool({
  name: "fill_form",
  title: "Fill in a PDF form",
  description:
    "Fills form fields by name (from get_form). Text fields take text, checkboxes true or false, radio groups and dropdowns one of their choices. Only Latin-1 text shows in most forms.",
  write: true,
  input: z.object({
    pdf: pdfInput,
    values: z
      .record(
        z.string(),
        z.union([z.string().max(5000), z.boolean(), z.array(z.string())]),
      )
      .describe("Field name to value."),
    saveAs: saveAsInput,
  }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const plan = { ...emptyPlan(row.pageCount), fields: input.values };
    const done = await saveEdits(ctx, row, plan, input.saveAs);
    return result(
      ctx,
      done,
      `Filled ${Object.keys(input.values).length - done.problems.length} fields.`,
    );
  },
});

const rotatePagesTool = defineTool({
  name: "rotate_pages",
  title: "Rotate pages",
  description: "Turns pages of a PDF clockwise by 90, 180 or 270 degrees.",
  write: true,
  input: z.object({
    pdf: pdfInput,
    pages: pagesInput,
    degrees: z.union([z.literal(90), z.literal(180), z.literal(270)]),
    saveAs: saveAsInput,
  }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const turned = new Set(pages(input.pages, row.pageCount));
    const plan = emptyPlan(row.pageCount);
    plan.pages = plan.pages.map((ref) =>
      turned.has(ref.index) ? { ...ref, rotate: input.degrees } : ref,
    );
    const done = await saveEdits(ctx, row, plan, input.saveAs);
    return result(ctx, done, `Rotated ${turned.size} pages.`);
  },
});

const deletePagesTool = defineTool({
  name: "delete_pages",
  title: "Delete pages",
  description: "Removes pages from a PDF. At least one page must stay.",
  write: true,
  input: z.object({ pdf: pdfInput, pages: pagesInput, saveAs: saveAsInput }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const gone = new Set(pages(input.pages, row.pageCount));
    if (gone.size >= row.pageCount) fail("A PDF needs at least one page.");
    const plan = emptyPlan(row.pageCount);
    plan.pages = plan.pages.filter((ref) => !gone.has(ref.index));
    const done = await saveEdits(ctx, row, plan, input.saveAs);
    return result(ctx, done, `Deleted ${gone.size} pages.`);
  },
});

const reorderPagesTool = defineTool({
  name: "reorder_pages",
  title: "Reorder pages",
  description:
    'Puts the pages of a PDF in a new order. Name every page once, like "3, 1-2, 4-10".',
  write: true,
  input: z.object({ pdf: pdfInput, order: pagesInput, saveAs: saveAsInput }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const order = pages(input.order, row.pageCount);
    if (order.length !== row.pageCount || new Set(order).size !== row.pageCount)
      fail(
        `Name each of the ${row.pageCount} pages once. To drop pages, use delete_pages.`,
      );
    const plan = emptyPlan(row.pageCount);
    plan.pages = order.map((index) => ({ source: BASE, index, rotate: 0 }));
    const done = await saveEdits(ctx, row, plan, input.saveAs);
    return result(ctx, done, "Reordered the pages.");
  },
});

const extractPagesTool = defineTool({
  name: "extract_pages",
  title: "Split pages out",
  description:
    "Copies pages of a PDF into a new PDF, in the order given. The original stays as it is.",
  write: true,
  input: z.object({
    pdf: pdfInput,
    pages: pagesInput,
    name: z.string().max(200).optional().describe("Name of the new PDF."),
  }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const wanted = pages(input.pages, row.pageCount);
    const doc = await loadForEdit(await readPdfBytes(row));
    const bytes = await savePdf(await extractPages(doc, wanted));
    const created = await addPdf(ctx.db, ctx.actor, {
      name: input.name?.trim() || splitName(row.name, wanted),
      bytes,
    });
    return {
      text: `Saved ${wanted.length} pages as ${created.name}.`,
      data: listed(ctx, created),
    };
  },
});

const mergePdfsTool = defineTool({
  name: "merge_pdfs",
  title: "Merge PDFs",
  description:
    "Joins two or more PDFs of the workspace into a new PDF, in the order given. The originals stay.",
  write: true,
  input: z.object({
    pdfs: z.array(pdfInput).min(2).max(50),
    name: z.string().max(200).optional().describe("Name of the new PDF."),
  }),
  async run(ctx, input) {
    const rows = [];
    for (const ref of input.pdfs) rows.push(await pdfRef(ctx, ref));
    const [first, ...rest] = rows;
    const sources: Record<string, PDFDocument> = {};
    const order: PageRef[] = [];
    for (let index = 0; index < first!.pageCount; index += 1)
      order.push({ source: BASE, index, rotate: 0 });
    for (const [at, row] of rest.entries()) {
      const source = `merge-${at}`;
      sources[source] = await loadForEdit(await readPdfBytes(row));
      for (let index = 0; index < sources[source].getPageCount(); index += 1)
        order.push({ source, index, rotate: 0 });
    }
    const plan = { ...emptyPlan(first!.pageCount), pages: order };
    const done = await saveEdits(
      ctx,
      first!,
      plan,
      input.name?.trim() || `${pdfTitle(first!.name)} (merged)`,
      sources,
    );
    return result(
      ctx,
      done,
      `Merged ${rows.length} PDFs, ${order.length} pages.`,
    );
  },
});

const markUpTool = defineTool({
  name: "mark_up",
  title: "Mark up a PDF",
  description:
    "Highlights text, adds notes and writes text on pages of a PDF. Highlights find their text on the page (every match, ignoring case). Notes and text take x and y in points from the top-left corner of the page as it shows; a page is about 595 x 842 points (A4) or 612 x 792 (Letter). Text is Helvetica, Latin-1 only.",
  write: true,
  input: z.object({
    pdf: pdfInput,
    highlights: z
      .array(
        z.object({
          page: z.number().int().min(1),
          text: z.string().min(1).max(500),
          color: z.enum(["yellow", "green", "blue", "pink"]).optional(),
        }),
      )
      .max(100)
      .optional(),
    notes: z
      .array(
        z.object({
          page: z.number().int().min(1),
          text: z.string().min(1).max(5000),
          x: z.number().min(0).optional(),
          y: z.number().min(0).optional(),
        }),
      )
      .max(100)
      .optional(),
    texts: z
      .array(
        z.object({
          page: z.number().int().min(1),
          text: z.string().min(1).max(2000),
          x: z.number().min(0),
          y: z.number().min(0),
          size: z.number().min(4).max(72).optional(),
        }),
      )
      .max(100)
      .optional(),
    saveAs: saveAsInput,
  }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const doc = await openReader(await readPdfBytes(row));
    const markups: Markup[] = [];
    const missing: string[] = [];
    const checkPage = (page: number) => {
      if (page > doc.numPages) fail(`The PDF has pages 1 to ${doc.numPages}.`);
      return pageKey(BASE, page - 1);
    };
    const colors = { yellow: 0, green: 1, blue: 2, pink: 3 } as const;
    try {
      for (const item of input.highlights ?? []) {
        const key = checkPage(item.page);
        const found = await findOnPage(doc, item.page, item.text);
        if (found.length === 0)
          missing.push(`"${item.text}" on page ${item.page}`);
        for (const rects of found)
          markups.push({
            id: crypto.randomUUID(),
            kind: "highlight",
            page: key,
            rects,
            color: HIGHLIGHT_COLORS[colors[item.color ?? "yellow"]]!,
          });
      }
      for (const item of input.notes ?? []) {
        const key = checkPage(item.page);
        const at = await pointOnPage(
          doc,
          item.page,
          item.x ?? 24,
          item.y ?? 24,
        );
        markups.push({
          id: crypto.randomUUID(),
          kind: "note",
          page: key,
          x: at.x,
          y: at.y - NOTE_SIZE,
          text: item.text,
        });
      }
      for (const item of input.texts ?? []) {
        const key = checkPage(item.page);
        const size = item.size ?? TEXT_SIZE;
        // y is the top of the text, so the baseline sits one font size lower.
        const at = await pointOnPage(doc, item.page, item.x, item.y + size);
        markups.push({
          id: crypto.randomUUID(),
          kind: "text",
          page: key,
          x: at.x,
          y: at.y,
          text: item.text,
          size,
          color: "#202124",
          rotate: at.rotate,
        });
      }
    } finally {
      await closeReader(doc);
    }
    if (markups.length === 0)
      return {
        isError: true,
        text: missing.length
          ? `Nothing to add: the text was not found (${missing.join(", ")}).`
          : "Pass highlights, notes or texts.",
      };
    const plan = { ...emptyPlan(row.pageCount), markups };
    const done = await saveEdits(ctx, row, plan, input.saveAs);
    const notFound = missing.length ? ` Not found: ${missing.join(", ")}.` : "";
    return result(ctx, done, `Added ${markups.length} markups.${notFound}`);
  },
});

const uploadPdfTool = defineTool({
  name: "upload_pdf",
  title: "Upload a PDF",
  description: `Saves a PDF in the workspace from base64, up to ${UPLOAD_LIMIT / 1024 / 1024} MB.`,
  write: true,
  input: z.object({
    name: z.string().min(1).max(200),
    base64: z.string().min(1),
  }),
  async run(ctx, input) {
    const bytes = new Uint8Array(Buffer.from(input.base64, "base64"));
    if (bytes.length > UPLOAD_LIMIT)
      return {
        isError: true,
        text: `The PDF is bigger than ${UPLOAD_LIMIT / 1024 / 1024} MB. Ask the person to upload it in Soroi PDF.`,
      };
    const created = await addPdf(ctx.db, ctx.actor, {
      name: input.name,
      bytes,
    });
    return {
      text: `Uploaded ${created.name}, ${created.pageCount} pages.`,
      data: listed(ctx, created),
    };
  },
});

const renamePdfTool = defineTool({
  name: "rename_pdf",
  title: "Rename a PDF",
  description: "Gives a PDF a new file name.",
  write: true,
  input: z.object({ pdf: pdfInput, name: z.string().min(1).max(200) }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const renamed = await renamePdf(ctx.db, ctx.actor, {
      id: row.id,
      name: input.name,
    });
    return { text: `Renamed to ${renamed.name}.`, data: renamed };
  },
});

const deletePdfTool = defineTool({
  name: "delete_pdf",
  title: "Delete a PDF",
  description:
    "Deletes a PDF for good. There is no trash, so ask the person first.",
  write: true,
  input: z.object({ pdf: pdfInput }),
  async run(ctx, input) {
    const row = await pdfRef(ctx, input.pdf);
    const gone = await deletePdf(ctx.db, ctx.actor, row.id);
    return { text: `Deleted ${gone.name}.`, data: gone };
  },
});

export const tools: McpTool[] = [
  listPdfsTool,
  readPdfTool,
  searchPdfTool,
  getFormTool,
  fillFormTool,
  rotatePagesTool,
  deletePagesTool,
  reorderPagesTool,
  extractPagesTool,
  mergePdfsTool,
  markUpTool,
  uploadPdfTool,
  renamePdfTool,
  deletePdfTool,
];
