import type { RelayClaims } from "@soroi/mcp";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { commentBodySchema } from "~/features/comments/comments";
import { addComment } from "~/features/comments/server/service";
import { stepsSchema } from "~/features/locations/locations";
import { addLocation } from "~/features/locations/server/service";
import {
  getProjectById,
  getProjectBySlug,
  listProjects,
} from "~/features/projects/server/service";
import { upsertTexts } from "~/features/sync/server/upsert-texts";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { failureMessage } from "~/features/translations/server/failure-message";
import {
  getKeyDetail,
  getProjectStats,
  getSheet,
  listChangeSets,
} from "~/features/translations/server/queries";
import {
  keySchema,
  localeCodeSchema,
} from "~/features/translations/translations";

function count(total: number, word: string) {
  return `${total} ${word}${total === 1 ? "" : "s"}`;
}

// The person and agent behind one MCP call. Soroi Account checked the workspace membership and access.
export interface ToolContext {
  db: DbOrTx;
  agent: RelayClaims;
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
  return tool;
}

const MESSAGE_HINT =
  "Say why, and name the task, e.g. 'Added checkout texts, task ABC-42'. People read it in the change log.";

const texts = z.record(localeCodeSchema, z.string().max(20_000));

const projectField = z
  .string()
  .min(1)
  .max(200)
  .describe("Project slug from list_projects. The project id works too.");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A project of another workspace is "not found", so its name does not leak.
async function loadProject(ctx: ToolContext, ref: string) {
  const found = UUID.test(ref)
    ? await getProjectById(ctx.db, ref)
    : await getProjectBySlug(ctx.db, ref);
  return found?.workspaceId === ctx.agent.workspaceId ? found : null;
}

function projectNotFound(ref: string): ToolOutput {
  return {
    text: `Project "${ref}" not found. Call list_projects.`,
    isError: true,
  };
}

function actorOf(ctx: ToolContext) {
  return {
    userId: ctx.agent.userId,
    source: "mcp" as const,
    tokenName: ctx.agent.clientName,
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_projects",
    title: "List projects",
    description:
      "The workspace's projects with their slug, languages and number of keys. Pass the slug as `project` to the other tools.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const projects = await listProjects(ctx.db, ctx.agent.workspaceId);
      return {
        text: `${count(projects.length, "project")}.`,
        data: projects.map((found) => ({
          slug: found.slug,
          name: found.name,
          sourceLocale: found.sourceLocale,
          locales: found.locales.map((locale) => locale.code),
          keys: found.stats.keys,
          drafts: found.stats.drafts,
          url: `${ctx.baseUrl}/p/${found.slug}`,
        })),
      };
    },
  }),
  defineTool({
    name: "project_info",
    title: "Project info",
    description:
      "The project's languages, its source language and how many texts each language has.",
    write: false,
    input: z.object({ project: projectField }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const stats = (await getProjectStats(ctx.db, [found.id])).get(found.id);
      return {
        text: `${found.name}: ${stats?.keys ?? 0} keys in ${found.locales.length} languages.`,
        data: {
          slug: found.slug,
          sourceLocale: found.sourceLocale,
          locales: found.locales,
          keys: stats?.keys ?? 0,
          filled: stats?.filled ?? {},
          drafts: stats?.drafts ?? 0,
          url: `${ctx.baseUrl}/p/${found.slug}`,
        },
      };
    },
  }),
  defineTool({
    name: "list_keys",
    title: "List keys",
    description:
      "Lists keys with their live texts and drafts. Search matches keys and texts. Use `missing` to find keys with no text in one language, and `stale` to find texts that may be out of sync: another language changed after them. `stale` on a key maps each such language to the languages that changed.",
    write: false,
    input: z.object({
      project: projectField,
      search: z.string().max(200).optional(),
      missing: localeCodeSchema.optional(),
      stale: z.boolean().optional(),
      limit: z.number().int().min(1).max(500).default(100),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const sheet = await getSheet(ctx.db, found.id, {
        q: input.search,
        missing: input.missing,
        stale: input.stale,
        limit: input.limit,
      });
      return {
        text: `${sheet.matching} keys match. Showing ${sheet.rows.length}.`,
        data: sheet.rows.map((row) => ({
          key: row.key,
          description: row.description || undefined,
          values: Object.fromEntries(
            Object.entries(row.cells).flatMap(([locale, cell]) =>
              cell.value === null ? [] : [[locale, cell.value]],
            ),
          ),
          drafts: Object.fromEntries(
            Object.entries(row.cells).flatMap(([locale, cell]) =>
              cell.draftValue === null ? [] : [[locale, cell.draftValue]],
            ),
          ),
          stale: Object.keys(row.stale).length > 0 ? row.stale : undefined,
        })),
      };
    },
  }),
  defineTool({
    name: "get_key",
    title: "Get key",
    description:
      "One key with its texts, drafts, comments, the pages where it shows and its full change history: who changed what, when and why.",
    write: false,
    input: z.object({ project: projectField, key: keySchema }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const detail = await getKeyDetail(ctx.db, found.id, input.key);
      if (!detail)
        return { text: `Key "${input.key}" not found.`, isError: true };
      return {
        text: detail.key
          ? `Key ${input.key}.`
          : `Key ${input.key} was deleted. History follows.`,
        data: {
          description: detail.key?.description,
          cells: detail.cells,
          stale: detail.stale,
          history: detail.history.slice(0, 50).map((row) => ({
            change: row.changeNumber,
            message: row.message,
            by: row.authorName,
            via: row.source,
            at: row.createdAt,
            kind: row.kind,
            locale: row.locale,
            before: row.before,
            after: row.after,
          })),
          comments: detail.comments.map((comment) => ({
            by: comment.tokenName
              ? `${comment.authorName ?? "Unknown"} (${comment.tokenName})`
              : comment.authorName,
            at: comment.createdAt,
            body: comment.body,
          })),
          places: detail.locations.map((place) => ({
            url: place.url,
            title: place.title,
            steps: place.steps,
            seenAt: place.seenAt,
          })),
        },
      };
    },
  }),
  defineTool({
    name: "comment_key",
    title: "Comment on a key",
    description:
      "Add a note on one key for the people who write and translate it, e.g. where the text shows or how long it may be. Comments do not change texts.",
    write: true,
    input: z.object({
      project: projectField,
      key: keySchema,
      body: commentBodySchema,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const result = await addComment(ctx.db, {
        projectId: found.id,
        key: input.key,
        body: input.body,
        actor: actorOf(ctx),
      });
      if (!result.ok)
        return { text: `Key "${input.key}" not found.`, isError: true };
      return { text: `Commented on ${input.key}.` };
    },
  }),
  defineTool({
    name: "add_key_place",
    title: "Add where a key shows",
    description:
      "Record a page where a key's text shows, with steps to reach it when the page needs a login or a flow, e.g. 'Sign in as a customer, add a product, open the cart'. People open the page from Copydeck and edit the text there. A place that exists gets the new steps.",
    write: true,
    input: z.object({
      project: projectField,
      key: keySchema,
      url: z.string().max(2000),
      steps: stepsSchema.default(""),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const result = await addLocation(ctx.db, {
        projectId: found.id,
        key: input.key,
        url: input.url,
        steps: input.steps,
      });
      if (!result.ok)
        return {
          text:
            result.reason === "url"
              ? "Give a full http or https page address."
              : `Key "${input.key}" not found.`,
          isError: true,
        };
      return { text: `Added ${input.url} to ${input.key}.` };
    },
  }),
  defineTool({
    name: "upsert_translations",
    title: "Add or change texts",
    description: `Adds keys and sets their texts as one change set. Missing keys are created. Set \`drafts\` instead of \`values\` for texts that must wait for a release: drafts go live only when a person publishes them. With overwrite false, texts that already exist and differ are left alone and returned as conflicts. ${MESSAGE_HINT}`,
    write: true,
    input: z.object({
      project: projectField,
      message: z.string().min(3).max(500),
      overwrite: z.boolean().default(true),
      keys: z
        .array(
          z.object({
            key: keySchema,
            description: z.string().max(2000).optional(),
            values: texts.optional(),
            drafts: texts.optional(),
          }),
        )
        .min(1)
        .max(1000),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const result = await upsertTexts(ctx.db, {
        projectId: found.id,
        actor: actorOf(ctx),
        message: input.message,
        keys: input.keys,
        overwrite: input.overwrite,
      });
      if (!result.ok) return { text: result.message, isError: true };
      const { response } = result;
      const summary =
        response.changeNumber === null
          ? "Nothing changed."
          : `Saved as change #${response.changeNumber}: ${count(response.keysCreated, "new key")}, ${count(response.valuesChanged, "text")}, ${count(response.draftsChanged, "draft")}.`;
      return { text: summary, data: response };
    },
  }),
  defineTool({
    name: "delete_keys",
    title: "Delete keys",
    description: `Deletes keys and their texts in every language. History keeps the old texts. ${MESSAGE_HINT}`,
    write: true,
    input: z.object({
      project: projectField,
      message: z.string().min(3).max(500),
      keys: z.array(keySchema).min(1).max(500),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const result = await applyChanges(ctx.db, {
        projectId: found.id,
        actor: actorOf(ctx),
        message: input.message,
        edits: input.keys.map((key) => ({ type: "deleteKey" as const, key })),
      });
      if (!result.ok) return { text: failureMessage(result), isError: true };
      return {
        text: `Deleted ${result.summary.keysDeleted} keys in change #${result.changeSet?.number}.`,
      };
    },
  }),
  defineTool({
    name: "list_changes",
    title: "List changes",
    description:
      "The latest change sets: number, message, who made them, from where, and which keys they touched.",
    write: false,
    input: z.object({
      project: projectField,
      limit: z.number().int().min(1).max(50).default(20),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return projectNotFound(input.project);
      const changes = await listChangeSets(ctx.db, found.id, {
        limit: input.limit,
      });
      return {
        text: `${changes.length} changes.`,
        data: changes.map((change) => ({
          number: change.number,
          message: change.message,
          by: change.authorName,
          via: change.source,
          client: change.tokenName,
          at: change.createdAt,
          counts: change.kinds,
          keys: change.keys,
        })),
      };
    },
  }),
];
