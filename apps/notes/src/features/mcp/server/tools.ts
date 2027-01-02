import type { DocNode } from "~/features/pages/doc";
import type { PagePlan } from "~/features/pages/plan";
import type { DbOrTx } from "~/platform/db";
import { tickedWhen } from "@soroi/suite/notes-plan";
import { z } from "zod/v4";
import { docToMarkdown, markdownToDoc } from "~/features/pages/markdown";
import { planSchema } from "~/features/pages/plan";
import {
  createPage,
  getPage,
  listPages,
  savePage,
  searchPages,
  setPlan,
} from "~/features/pages/server/service";
import { getTaskSettings } from "~/features/tasks/server/service";
import { inBacklog, openTasks, todayIn } from "~/features/tasks/tasks";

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

// The editor refuses docs above 2 MB. The MCP keeps the same limit.
const MAX_DOC_BYTES = 2_000_000;

const plural = (n: number, word: string) =>
  `${n} ${word}${n === 1 ? "" : "s"}.`;

const fail = (text: string): ToolOutput => ({ isError: true, text });

const pageUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;

type Summary = Awaited<ReturnType<typeof listPages>>[number];

// A page by id, or by title (newest first when two pages share a title).
function pageByRef(pages: Summary[], ref: string) {
  const wanted = ref.trim().toLowerCase();
  return (
    pages.find((p) => p.id === ref.trim()) ??
    pages.find((p) => p.title.trim().toLowerCase() === wanted)
  );
}

function toDoc(pages: Summary[], markdown: string) {
  const { doc, missing } = markdownToDoc(
    markdown,
    (ref) => pageByRef(pages, ref)?.id ?? null,
  );
  if (missing.length > 0) {
    return {
      error: `No page for ${missing.map((ref) => `[[${ref}]]`).join(", ")}. Create it first with create_page, or use plain text.`,
    };
  }
  if (JSON.stringify(doc).length > MAX_DOC_BYTES) {
    return { error: "The page is too long." };
  }
  return { doc };
}

const titleOf = (pages: Summary[]) => (id: string) =>
  pages.find((p) => p.id === id)?.title || null;

const listed = (ctx: ToolContext, row: Summary) => ({
  id: row.id,
  title: row.title || "Untitled",
  excerpt: row.excerpt,
  shared: row.shared,
  updatedAt: row.updatedAt,
  url: pageUrl(ctx, row.id),
});

const pageRef = z.string().min(1).describe("The page id, or its exact title.");

const markdownInput = z
  .string()
  .max(500_000)
  .describe(
    "Markdown: headings (#, ##, ###), lists, checklists (- [ ] and - [x]), quotes, code, links, images. Link another page with [[Page title]].",
  );

const whenInput = z
  .object({
    date: z.string().describe("The day, like 2026-12-04."),
    time: z
      .string()
      .nullable()
      .default(null)
      .describe("Start time like 09:30. Null for the whole day."),
    endDate: z
      .string()
      .nullable()
      .default(null)
      .describe("The last day, for a page over several days."),
    endTime: z
      .string()
      .nullable()
      .default(null)
      .describe("End time like 10:30."),
  })
  .nullable()
  .optional()
  .describe(
    "When the page happens. It shows on that day in Soroi Calendar. null removes the date.",
  );

const taskInput = z
  .enum(["none", "open", "done"])
  .optional()
  .describe(
    "Makes the page an open or done task, or a plain page (none). done without a when moves the task to today, so Calendar shows it on the day it was done.",
  );

const doneOf = { none: null, open: false, done: true } as const;

// Applies the agent's when and task on top of the page's current plan. Undefined keeps a part.
async function applyPlan(
  ctx: ToolContext,
  pageId: string,
  current: PagePlan | null,
  input: { when?: z.infer<typeof whenInput>; task?: z.infer<typeof taskInput> },
) {
  if (input.when === undefined && input.task === undefined) return null;
  const when =
    input.when === undefined
      ? (current?.when ?? null)
      : input.when && { ...input.when, remind: current?.when?.remind ?? null };
  const done =
    input.task === undefined ? (current?.done ?? null) : doneOf[input.task];
  // A task ticked off without a new date moves to today, as in the apps.
  const ticked =
    done === true && current?.done !== true && input.when === undefined;
  const parsed = planSchema.safeParse({
    when: ticked ? tickedWhen(when, todayIn("UTC")) : when,
    done,
  });
  if (!parsed.success)
    return parsed.error.issues[0]?.message ?? "Not a valid date.";
  await setPlan(
    ctx.db,
    ctx.actor.workspaceId,
    ctx.actor.userId,
    pageId,
    parsed.data,
  );
  return null;
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_tasks",
    title: "List tasks",
    description:
      "Lists the open tasks, soonest due first; tasks without a due date come last. A task stays open until it is done. inBacklog marks tasks nobody touched for the person's backlog time; the app hides them from the main list. Add a task with create_page and task open; when.date is its due date. update_page on a backlog task brings it back.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const tasks = openTasks(await listPages(ctx.db, ctx.actor.workspaceId));
      const { backlogDays } = await getTaskSettings(ctx.db, ctx.actor.userId);
      // The MCP call carries no time zone, so the days count in UTC.
      const today = todayIn("UTC");
      return {
        text:
          tasks.length === 0
            ? "No open tasks."
            : plural(tasks.length, "open task"),
        data:
          tasks.length === 0
            ? undefined
            : tasks.map((row) => ({
                id: row.id,
                title: row.title || "Untitled",
                due: row.plan?.when?.date ?? null,
                time: row.plan?.when?.time ?? null,
                excerpt: row.excerpt,
                inBacklog: inBacklog(row, today, "UTC", backlogDays),
                url: pageUrl(ctx, row.id),
              })),
      };
    },
  }),
  defineTool({
    name: "list_pages",
    title: "List pages",
    description: "Lists the pages of the workspace, last changed first.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const pages = await listPages(ctx.db, ctx.actor.workspaceId);
      return {
        text:
          pages.length === 0 ? "No pages yet." : plural(pages.length, "page"),
        data:
          pages.length === 0 ? undefined : pages.map((row) => listed(ctx, row)),
      };
    },
  }),
  defineTool({
    name: "search_pages",
    title: "Search pages",
    description: "Finds pages whose title or text contains the words.",
    write: false,
    input: z.object({ query: z.string().trim().min(1).max(100) }),
    run: async (ctx, input) => {
      const rows = await searchPages(
        ctx.db,
        ctx.actor.workspaceId,
        input.query,
      );
      return {
        text:
          rows.length === 0 ? "No page matches." : plural(rows.length, "page"),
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
    name: "get_page",
    title: "Get page",
    description:
      "Returns a page as Markdown, with the pages that link to it. Page links show as [[Page title]].",
    write: false,
    input: z.object({ page: pageRef }),
    run: async (ctx, input) => {
      const pages = await listPages(ctx.db, ctx.actor.workspaceId);
      const found = pageByRef(pages, input.page);
      if (!found) return fail(`No page "${input.page}". Call list_pages.`);
      const detail = await getPage(ctx.db, ctx.actor.workspaceId, found.id);
      const markdown = docToMarkdown(detail.page.doc, titleOf(pages));
      return {
        text: `# ${detail.page.title || "Untitled"}\n\n${markdown || "(empty page)"}`,
        data: {
          id: detail.page.id,
          url: pageUrl(ctx, detail.page.id),
          shared: detail.page.shareId !== null,
          plan: detail.page.plan,
          updatedAt: detail.page.updatedAt,
          linkedFrom: detail.backlinks.map((row) => row.title || "Untitled"),
        },
      };
    },
  }),
  defineTool({
    name: "create_page",
    title: "Create page",
    description:
      "Creates a page with a title and optional Markdown content. With when it gets a date; with task it is a task, and when.date is its due date. Tasks show in the Tasks list until done.",
    write: true,
    input: z.object({
      title: z.string().trim().min(1).max(200),
      markdown: markdownInput.default(""),
      when: whenInput,
      task: taskInput,
    }),
    run: async (ctx, input) => {
      // Convert first, so a bad page link leaves no half-made page behind.
      const pages = await listPages(ctx.db, ctx.actor.workspaceId);
      const converted = toDoc(pages, input.markdown);
      if (converted.error !== undefined) return fail(converted.error);
      const created = await createPage(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        input.title,
      );
      if (converted.doc.content?.length) {
        await savePage(
          ctx.db,
          ctx.actor.workspaceId,
          ctx.actor.userId,
          created.id,
          { doc: converted.doc },
        );
      }
      const planError = await applyPlan(ctx, created.id, null, input);
      if (planError)
        return fail(`Created the page, but not its date: ${planError}`);
      return {
        text: `Created "${input.title}". Open ${pageUrl(ctx, created.id)}`,
        data: { id: created.id },
      };
    },
  }),
  defineTool({
    name: "update_page",
    title: "Update page",
    description:
      "Renames a page, sets its content from Markdown, or sets its date and task state. markdown replaces the whole page; with append true it is added at the end.",
    write: true,
    input: z.object({
      page: pageRef,
      title: z.string().trim().min(1).max(200).optional(),
      markdown: markdownInput.optional(),
      append: z.boolean().default(false),
      when: whenInput,
      task: taskInput,
    }),
    run: async (ctx, input) => {
      const pages = await listPages(ctx.db, ctx.actor.workspaceId);
      const found = pageByRef(pages, input.page);
      if (!found) return fail(`No page "${input.page}". Call list_pages.`);
      let doc: DocNode | undefined;
      if (input.markdown !== undefined) {
        const converted = toDoc(pages, input.markdown);
        if (converted.error !== undefined) return fail(converted.error);
        doc = converted.doc;
        if (input.append) {
          const current = await getPage(
            ctx.db,
            ctx.actor.workspaceId,
            found.id,
          );
          doc = {
            type: "doc",
            content: [
              ...(current.page.doc.content ?? []),
              ...(converted.doc.content ?? []),
            ],
          };
        }
      }
      const planChange = input.when !== undefined || input.task !== undefined;
      if (doc === undefined && input.title === undefined && !planChange) {
        return fail("Give a title, markdown, when or task to change.");
      }
      if (planChange) {
        const current = await getPage(ctx.db, ctx.actor.workspaceId, found.id);
        const planError = await applyPlan(
          ctx,
          found.id,
          current.page.plan,
          input,
        );
        if (planError) return fail(planError);
      }
      if (doc === undefined && input.title === undefined) {
        return { text: `Saved. Open ${pageUrl(ctx, found.id)}` };
      }
      await savePage(
        ctx.db,
        ctx.actor.workspaceId,
        ctx.actor.userId,
        found.id,
        {
          title: input.title,
          doc,
        },
      );
      return { text: `Saved. Open ${pageUrl(ctx, found.id)}` };
    },
  }),
];
