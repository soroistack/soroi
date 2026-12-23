import type { DocNode } from "~/features/documents/doc";
import type { DocumentSummary } from "~/features/documents/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { bodyProblem } from "~/features/documents/body-check";
import { MAX_BODY_BYTES } from "~/features/documents/doc";
import { docToMarkdown, markdownToDoc } from "~/features/documents/markdown";
import { PAGE_SIZES } from "~/features/documents/page-setup";
import {
  createDocument,
  findDocument,
  listDocuments,
  removeDocument,
  saveDocument,
  searchDocuments,
} from "~/features/documents/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
  canWrite: boolean;
}

export interface ToolContext {
  db: DbOrTx;
  actor: McpActor;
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

const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}.`;

const fail = (text: string): ToolOutput => ({ isError: true, text });

const documentUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/d/${id}`;

// A document by id, or by title (newest first when two documents share a title).
function documentByRef(documents: DocumentSummary[], ref: string) {
  const wanted = ref.trim().toLowerCase();
  return (
    documents.find((row) => row.id === ref.trim()) ??
    documents.find((row) => row.title.trim().toLowerCase() === wanted)
  );
}

function toBody(markdown: string) {
  const body = markdownToDoc(markdown);
  if (JSON.stringify(body).length > MAX_BODY_BYTES)
    return { error: "The document is too long." };
  const problem = bodyProblem(body);
  return problem
    ? {
        error: `This Markdown makes a document the editor cannot show: ${problem}`,
      }
    : { body };
}

const listed = (ctx: ToolContext, row: DocumentSummary) => ({
  id: row.id,
  title: row.title || "Untitled document",
  excerpt: row.excerpt,
  pageSize: row.pageSize,
  shared: row.shared,
  updatedAt: row.updatedAt,
  url: documentUrl(ctx, row.id),
});

const documentRef = z
  .string()
  .min(1)
  .describe("The document id, or its exact title.");

const markdownInput = z
  .string()
  .max(1_000_000)
  .describe(
    "Markdown: headings (# to ####), bold, italic, strikethrough, lists, quotes, code, links, images, GFM tables. A line with only \\pagebreak starts a new page.",
  );

const pageSizeInput = z.enum(PAGE_SIZES).describe("Paper size: a4 or letter.");

export const tools: McpTool[] = [
  defineTool({
    name: "list_documents",
    title: "List documents",
    description: "Lists the documents of the workspace, last changed first.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const rows = await listDocuments(ctx.db, ctx.actor.workspaceId);
      return {
        text:
          rows.length === 0
            ? "No documents yet."
            : plural(rows.length, "document"),
        data:
          rows.length === 0 ? undefined : rows.map((row) => listed(ctx, row)),
      };
    },
  }),
  defineTool({
    name: "search_documents",
    title: "Search documents",
    description: "Finds documents whose title or text contains the words.",
    write: false,
    input: z.object({ query: z.string().trim().min(1).max(100) }),
    run: async (ctx, input) => {
      const rows = await searchDocuments(
        ctx.db,
        ctx.actor.workspaceId,
        input.query,
      );
      return {
        text:
          rows.length === 0
            ? "No document matches."
            : plural(rows.length, "document"),
        data:
          rows.length === 0
            ? undefined
            : rows.map((row) => ({
                ...listed(ctx, row),
                snippet: row.snippet,
              })),
      };
    },
  }),
  defineTool({
    name: "get_document",
    title: "Get document",
    description:
      "Returns a document as Markdown. Fonts, colours and alignment are not part of the Markdown.",
    write: false,
    input: z.object({ document: documentRef }),
    run: async (ctx, input) => {
      const rows = await listDocuments(ctx.db, ctx.actor.workspaceId);
      const found = documentByRef(rows, input.document);
      if (!found)
        return fail(`No document "${input.document}". Call list_documents.`);
      const full = await findDocument(ctx.db, ctx.actor.workspaceId, found.id);
      const markdown = docToMarkdown(full.body);
      return {
        text: `# ${full.title || "Untitled document"}\n\n${markdown || "(empty document)"}`,
        data: {
          id: full.id,
          url: documentUrl(ctx, full.id),
          pageSize: full.pageSize,
          shared: full.shareId !== null,
          updatedAt: full.updatedAt,
        },
      };
    },
  }),
  defineTool({
    name: "create_document",
    title: "Create document",
    description:
      "Creates a document with a title and optional Markdown content. The title is the document's name, not a heading in it.",
    write: true,
    input: z.object({
      title: z.string().trim().min(1).max(200),
      markdown: markdownInput.default(""),
      pageSize: pageSizeInput.default("a4"),
    }),
    run: async (ctx, input) => {
      const converted = toBody(input.markdown);
      if (converted.error !== undefined) return fail(converted.error);
      const created = await createDocument(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        { title: input.title, body: converted.body, pageSize: input.pageSize },
      );
      return {
        text: `Created "${input.title}". Open ${documentUrl(ctx, created.id)}`,
        data: { id: created.id },
      };
    },
  }),
  defineTool({
    name: "update_document",
    title: "Update document",
    description:
      "Renames a document, sets its paper size, or sets its content from Markdown. markdown replaces the whole document and drops fonts, colours and alignment; with append true it is added at the end and the rest stays as it is.",
    write: true,
    input: z.object({
      document: documentRef,
      title: z.string().trim().min(1).max(200).optional(),
      markdown: markdownInput.optional(),
      append: z.boolean().default(false),
      pageSize: pageSizeInput.optional(),
    }),
    run: async (ctx, input) => {
      const rows = await listDocuments(ctx.db, ctx.actor.workspaceId);
      const found = documentByRef(rows, input.document);
      if (!found)
        return fail(`No document "${input.document}". Call list_documents.`);
      let body: DocNode | undefined;
      if (input.markdown !== undefined) {
        const converted = toBody(input.markdown);
        if (converted.error !== undefined) return fail(converted.error);
        body = converted.body;
        if (input.append) {
          const current = await findDocument(
            ctx.db,
            ctx.actor.workspaceId,
            found.id,
          );
          body = {
            type: "doc",
            content: [
              ...(current.body.content ?? []),
              ...(converted.body.content ?? []),
            ],
          };
          if (JSON.stringify(body).length > MAX_BODY_BYTES)
            return fail("The document is too long.");
        }
      }
      if (
        body === undefined &&
        input.title === undefined &&
        input.pageSize === undefined
      ) {
        return fail("Give a title, markdown or pageSize to change.");
      }
      await saveDocument(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        found.id,
        { title: input.title, body, pageSize: input.pageSize },
      );
      return { text: `Saved. Open ${documentUrl(ctx, found.id)}` };
    },
  }),
  defineTool({
    name: "delete_document",
    title: "Delete document",
    description:
      "Deletes a document for good. Ask the person before you call it.",
    write: true,
    input: z.object({ document: documentRef }),
    run: async (ctx, input) => {
      const rows = await listDocuments(ctx.db, ctx.actor.workspaceId);
      const found = documentByRef(rows, input.document);
      if (!found)
        return fail(`No document "${input.document}". Call list_documents.`);
      await removeDocument(ctx.db, ctx.actor.workspaceId, found.id);
      return { text: `Deleted "${found.title || "Untitled document"}".` };
    },
  }),
];
