import type { RelayClaims } from "@soroi/mcp";
import type { MergeChoice } from "~/features/branches/branches";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  branchNameSchema,
  branchOrNull,
  isConflict,
  MAIN_BRANCH,
  mergeChoiceSchema,
  mergeItemId,
  refNameSchema,
} from "~/features/branches/branches";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
import {
  createBranch,
  findBranch,
  listBranches,
  loadBranchOverlay,
  mergeBranch,
  planMerge,
} from "~/features/branches/server/service";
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
  "`message` is optional. When you know why, say it and name the task, e.g. 'Added checkout texts, task ABC-42'. Without it the change log lists the keys.";

const texts = z.record(localeCodeSchema, z.string().max(20_000));

const branchParam = z
  .string()
  .max(60)
  .optional()
  .describe(
    "A branch name. Leave it out, or pass 'main', to work on main. Branch texts stay off main until a merge.",
  );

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

async function overlayOf(
  ctx: ToolContext,
  projectId: string,
  name: string | undefined,
) {
  const branch = branchOrNull(name);
  if (!branch) return { overlay: null };
  const overlay = await loadBranchOverlay(ctx.db, projectId, branch);
  if (!overlay)
    return {
      error: {
        text: `Branch "${branch}" not found. Create it with create_branch.`,
        isError: true,
      },
    };
  return { overlay };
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
          openBranches: found.stats.branches,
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
          openBranches: stats?.branches ?? 0,
          url: `${ctx.baseUrl}/p/${found.slug}`,
        },
      };
    },
  }),
  defineTool({
    name: "list_keys",
    title: "List keys",
    description:
      "Lists keys with their texts, on main or on a branch. Search matches keys and texts. Use `missing` to find keys with no text in one language, and `stale` to find texts that may be out of sync: another language changed after them. `stale` on a key maps each such language to the languages that changed. On a branch, `changed` lists the languages the branch changed, and `changedOnly` lists only keys the branch touched.",
    write: false,
    input: z.object({
      project: projectField,
      search: z.string().max(200).optional(),
      missing: localeCodeSchema.optional(),
      stale: z.boolean().optional(),
      branch: branchParam,
      changedOnly: z.boolean().optional(),
      limit: z.number().int().min(1).max(500).default(100),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const { overlay, error } = await overlayOf(ctx, project.id, input.branch);
      if (error) return error;
      const sheet = await getSheet(
        ctx.db,
        project.id,
        {
          q: input.search,
          missing: input.missing,
          stale: input.stale,
          changed: input.changedOnly,
          limit: input.limit,
        },
        overlay,
      );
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
          changed: overlay
            ? Object.entries(row.cells)
                .filter(([, cell]) => cell.changed)
                .map(([locale]) => locale)
            : undefined,
          newOnBranch: row.isNew || undefined,
          stale: Object.keys(row.stale).length > 0 ? row.stale : undefined,
        })),
      };
    },
  }),
  defineTool({
    name: "get_key",
    title: "Get key",
    description:
      "One key with its texts (on main or a branch), comments, the pages where it shows and its full change history: who changed what, when, why and on which branch.",
    write: false,
    input: z.object({
      project: projectField,
      key: keySchema,
      branch: branchParam,
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const { overlay, error } = await overlayOf(ctx, project.id, input.branch);
      if (error) return error;
      const detail = await getKeyDetail(ctx.db, project.id, input.key, overlay);
      if (!detail)
        return { text: `Key "${input.key}" not found.`, isError: true };
      return {
        text: detail.key
          ? `Key ${input.key}.`
          : detail.branchKey
            ? `Key ${input.key}, added on branch ${input.branch}.`
            : `Key ${input.key} was deleted. History follows.`,
        data: {
          description: detail.key?.description ?? detail.branchKey?.description,
          cells: detail.cells,
          stale: detail.stale,
          history: detail.history.slice(0, 50).map((row) => ({
            change: row.changeNumber,
            message: row.message,
            by: row.authorName,
            via: row.source,
            at: row.createdAt,
            kind: row.kind,
            branch: row.branch ?? undefined,
            mergedBranch: row.mergedBranch ?? undefined,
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
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const result = await addComment(ctx.db, {
        projectId: project.id,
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
      "Record a page where a key's text shows, with steps to reach it when the page needs a login or a flow, e.g. 'Sign in as a customer, add a product, open the cart'. People open the page from Soroi Translate and edit the text there. A place that exists gets the new steps.",
    write: true,
    input: z.object({
      project: projectField,
      key: keySchema,
      url: z.string().max(2000),
      steps: stepsSchema.default(""),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const result = await addLocation(ctx.db, {
        projectId: project.id,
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
    description: `Adds keys and sets their texts as one change set. Missing keys are created. Pass \`branch\` for texts of a feature that is not released yet: they stay off main, and \`translate pull\` writes them only with --branch, until someone merges the branch. With overwrite false, texts that already exist and differ are left alone and returned as conflicts. ${MESSAGE_HINT}`,
    write: true,
    input: z.object({
      project: projectField,
      message: z.string().max(500).optional(),
      branch: branchParam,
      overwrite: z.boolean().default(true),
      keys: z
        .array(
          z.object({
            key: keySchema,
            description: z.string().max(2000).optional(),
            values: texts.optional(),
          }),
        )
        .min(1)
        .max(1000),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const branch = branchOrNull(input.branch);
      const result = await upsertTexts(ctx.db, {
        projectId: project.id,
        actor: actorOf(ctx),
        message: input.message,
        keys: input.keys,
        overwrite: input.overwrite,
        branch,
      });
      if (!result.ok) return { text: result.message, isError: true };
      const { response } = result;
      const summary =
        response.changeNumber === null
          ? "Nothing changed."
          : `Saved as change #${response.changeNumber}${branch ? ` on branch ${branch}` : ""}: ${count(response.keysCreated, "new key")}, ${count(response.valuesChanged, "text")}.`;
      return { text: summary, data: response };
    },
  }),
  defineTool({
    name: "delete_keys",
    title: "Delete keys",
    description: `Deletes keys and their texts in every language. History keeps the old texts. On a branch, only keys added on that branch can be deleted. ${MESSAGE_HINT}`,
    write: true,
    input: z.object({
      project: projectField,
      message: z.string().max(500).optional(),
      branch: branchParam,
      keys: z.array(keySchema).min(1).max(500),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const branch = branchOrNull(input.branch);
      const change = {
        projectId: project.id,
        actor: actorOf(ctx),
        message: input.message,
        edits: input.keys.map((key) => ({ type: "deleteKey" as const, key })),
      };
      const result = branch
        ? await applyBranchChanges(ctx.db, { ...change, branch })
        : await applyChanges(ctx.db, change);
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
      "The latest change sets: number, message, who made them, from where, on which branch, and which keys they touched. Pass `branch` for one branch's changes, or 'main' for main's only.",
    write: false,
    input: z.object({
      project: projectField,
      limit: z.number().int().min(1).max(50).default(20),
      branch: z.string().max(60).optional(),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const changes = await listChangeSets(ctx.db, project.id, {
        limit: input.limit,
        branch:
          input.branch === undefined ? undefined : branchOrNull(input.branch),
      });
      return {
        text: `${changes.length} changes.`,
        data: changes.map((change) => ({
          number: change.number,
          message: change.message,
          by: change.authorName,
          via: change.source,
          client: change.tokenName,
          branch: change.branch ?? undefined,
          mergedBranch: change.mergedBranch ?? undefined,
          at: change.createdAt,
          counts: change.kinds,
          keys: change.keys,
        })),
      };
    },
  }),
  defineTool({
    name: "list_branches",
    title: "List branches",
    description:
      "The project's branches, like git branches: open ones first, then merged ones. Each has its parent (the branch it was made from, null for main), changed texts, new keys and conflicts with its parent.",
    write: false,
    input: z.object({ project: projectField }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const rows = await listBranches(ctx.db, project.id);
      const slug = project.slug;
      return {
        text: rows.length === 0 ? "No branches." : `${rows.length} branches.`,
        data: rows.map((row) => ({
          name: row.name,
          parent: row.parentName ?? MAIN_BRANCH,
          state: row.mergedAt ? "merged" : "open",
          texts: row.texts,
          newKeys: row.newKeys,
          conflicts: row.conflicts,
          changes: row.changes,
          createdBy: row.createdBy,
          mergedIn: row.mergeChangeNumber ?? undefined,
          url: `${ctx.baseUrl}/p/${encodeURIComponent(slug)}/branches/${encodeURIComponent(row.name)}`,
        })),
      };
    },
  }),
  defineTool({
    name: "get_branch",
    title: "Get branch",
    description:
      "What merging a branch into a target would do, per text: the branch's text (source), the target's text now, and the base both started from. The target is the branch's parent unless you pass `into` (main or another branch). Status 'conflict' means the target changed the text too; 'deleted' means the target no longer has the key.",
    write: false,
    input: z.object({
      project: projectField,
      branch: z.string().max(60),
      into: refNameSchema.optional(),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const found = await findBranch(ctx.db, project.id, input.branch);
      if (!found)
        return { text: `Branch "${input.branch}" not found.`, isError: true };
      const plan = await planMerge(
        ctx.db,
        project.id,
        input.branch,
        input.into ?? found.parentName,
      );
      if (!plan.ok) return { text: plan.message, isError: true };
      const conflicts = plan.items.filter(isConflict).length;
      return {
        text: `${input.branch} into ${plan.target}: ${count(plan.items.length, "text")}, ${count(plan.newKeys.length, "new key")}, ${count(conflicts, "conflict")}.${plan.branch.mergedAt ? " Merged into main." : ""}`,
        data: plan,
      };
    },
  }),
  defineTool({
    name: "create_branch",
    title: "Create branch",
    description:
      "Creates a branch for a feature's texts, e.g. 'checkout-redesign'. It starts from main, or from the branch in `from` with all of that branch's changes. Write to it with upsert_translations and `branch`. The parent stays as it is until the branch is merged.",
    write: true,
    input: z.object({
      project: projectField,
      name: branchNameSchema,
      from: refNameSchema.optional(),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      const result = await createBranch(ctx.db, {
        projectId: project.id,
        name: input.name,
        userId: ctx.agent.userId,
        from: input.from,
      });
      if (!result.ok) return { text: result.message, isError: true };
      return {
        text: `Created branch ${input.name} from ${input.from ?? MAIN_BRANCH}.`,
      };
    },
  }),
  defineTool({
    name: "merge_branch",
    title: "Merge branch",
    description: `Merges \`source\` into \`into\` as one change set, like git merge. Either may be main or any open branch; \`into\` defaults to the source's parent. A branch merged into main closes; one merged into another branch stays open. Merge main into a branch to bring it up to date. When both sides changed a text, the merge stops and lists the conflicts. Then pass \`choices\` with 'source' or 'target' per text, or \`take\` for all. Ask the person before you pick a side for them. ${MESSAGE_HINT}`,
    write: true,
    input: z.object({
      project: projectField,
      source: refNameSchema,
      into: refNameSchema.optional(),
      message: z.string().max(500).optional(),
      take: mergeChoiceSchema.optional(),
      choices: z
        .array(
          z.object({
            key: keySchema,
            locale: localeCodeSchema,
            take: mergeChoiceSchema,
          }),
        )
        .max(5000)
        .optional(),
    }),
    async run(ctx, input) {
      const project = await loadProject(ctx, input.project);
      if (!project) return projectNotFound(input.project);
      let target = input.into;
      if (!target) {
        const found =
          input.source === MAIN_BRANCH
            ? null
            : await findBranch(ctx.db, project.id, input.source);
        if (!found)
          return {
            text:
              input.source === MAIN_BRANCH
                ? "Pass `into`: the branch to merge main into."
                : `Branch "${input.source}" not found.`,
            isError: true,
          };
        target = found.parentName ?? MAIN_BRANCH;
      }
      const choices: Record<string, MergeChoice> = {};
      if (input.take) {
        const plan = await planMerge(ctx.db, project.id, input.source, target);
        for (const item of plan.ok ? plan.items.filter(isConflict) : [])
          choices[mergeItemId(item.key, item.locale)] = input.take;
      }
      for (const choice of input.choices ?? [])
        choices[mergeItemId(choice.key, choice.locale)] = choice.take;
      const result = await mergeBranch(ctx.db, {
        projectId: project.id,
        source: input.source,
        target,
        actor: actorOf(ctx),
        message: input.message,
        choices,
      });
      if (!result.ok)
        return {
          text: result.message,
          data: result.conflicts?.map((item) => ({
            key: item.key,
            locale: item.locale,
            source: item.source,
            target: item.target,
            base: item.base,
            status: item.status,
          })),
          isError: true,
        };
      return {
        text: result.changeNumber
          ? `Merged ${input.source} into ${target} as change #${result.changeNumber}: ${count(result.keys, "new key")}, ${count(result.texts, "text")}.${result.closed ? ` ${input.source} is closed.` : ""}`
          : `Merged ${input.source} into ${target}. It already had the texts.`,
      };
    },
  }),
];
