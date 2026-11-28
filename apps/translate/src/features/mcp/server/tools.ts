import type { TokenActor } from "~/features/api-tokens/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { commentBodySchema } from "~/features/comments/comments";
import { addComment } from "~/features/comments/server/service";
import { stepsSchema } from "~/features/locations/locations";
import { addLocation } from "~/features/locations/server/service";
import { getProjectById } from "~/features/projects/server/service";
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

export interface ToolContext {
  db: DbOrTx;
  token: TokenActor;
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

export const tools: McpTool[] = [
  defineTool({
    name: "project_info",
    title: "Project info",
    description:
      "The project's languages, its source language and how many texts each language has.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const found = await getProjectById(ctx.db, ctx.token.projectId);
      if (!found) return { text: "Project not found.", isError: true };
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
      search: z.string().max(200).optional(),
      missing: localeCodeSchema.optional(),
      stale: z.boolean().optional(),
      limit: z.number().int().min(1).max(500).default(100),
    }),
    async run(ctx, input) {
      const sheet = await getSheet(ctx.db, ctx.token.projectId, {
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
    input: z.object({ key: keySchema }),
    async run(ctx, input) {
      const detail = await getKeyDetail(ctx.db, ctx.token.projectId, input.key);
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
              ? `${comment.authorName ?? "Unknown"} (token ${comment.tokenName})`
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
    input: z.object({ key: keySchema, body: commentBodySchema }),
    async run(ctx, input) {
      const result = await addComment(ctx.db, {
        projectId: ctx.token.projectId,
        key: input.key,
        body: input.body,
        actor: {
          userId: ctx.token.userId,
          source: "mcp",
          tokenName: ctx.token.name,
        },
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
      key: keySchema,
      url: z.string().max(2000),
      steps: stepsSchema.default(""),
    }),
    async run(ctx, input) {
      const result = await addLocation(ctx.db, {
        projectId: ctx.token.projectId,
        ...input,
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
      const result = await upsertTexts(ctx.db, {
        projectId: ctx.token.projectId,
        actor: {
          userId: ctx.token.userId,
          source: "mcp",
          tokenName: ctx.token.name,
        },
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
      message: z.string().min(3).max(500),
      keys: z.array(keySchema).min(1).max(500),
    }),
    async run(ctx, input) {
      const result = await applyChanges(ctx.db, {
        projectId: ctx.token.projectId,
        actor: {
          userId: ctx.token.userId,
          source: "mcp",
          tokenName: ctx.token.name,
        },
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
    input: z.object({ limit: z.number().int().min(1).max(50).default(20) }),
    async run(ctx, input) {
      const changes = await listChangeSets(ctx.db, ctx.token.projectId, {
        limit: input.limit,
      });
      return {
        text: `${changes.length} changes.`,
        data: changes.map((change) => ({
          number: change.number,
          message: change.message,
          by: change.authorName,
          via: change.source,
          token: change.tokenName,
          at: change.createdAt,
          counts: change.kinds,
          keys: change.keys,
        })),
      };
    },
  }),
];
