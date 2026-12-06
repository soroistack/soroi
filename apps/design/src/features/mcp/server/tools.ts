import type { McpActor } from "~/features/mcp/server/mcp-actor";
import type { Access } from "~/features/prototypes/prototypes";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  composeDesignRules,
  RULE_TOPICS,
} from "~/features/middleware/design-rules";
import {
  briefSchema,
  canEdit,
  htmlSchema,
  MAX_OPTIONS,
  noteSchema,
  optionNameSchema,
  titleSchema,
} from "~/features/prototypes/prototypes";
import {
  accessTo,
  addOptions,
  createPrototype,
  deleteOption,
  getOption,
  listPrototypes,
  optionAccess,
  optionsOf,
  saveOption,
  updatePrototype,
} from "~/features/prototypes/server/service";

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
  return tool;
}

const HTML_RULES =
  "One complete HTML document per option: <!doctype html>, CSS in a <style> tag, no build step. Lay out with flexbox or grid and the gap property, and give boxes padding instead of empty spacer elements: people fix spacing and alignment by dragging in the editor, and that works on gap, padding, margin and flex alignment. Avoid absolute positioning for layout. Scripts run only in preview, not while people tweak, so the page must look right without JavaScript. Fonts from Google Fonts by <link> are fine. Images by https URL or inline SVG.";

const prototypeField = z.uuid().describe("The prototype id.");
const optionField = z.uuid().describe("The option id.");

const optionInput = z.object({
  name: optionNameSchema
    .optional()
    .describe(
      'Short name, like "Option A" or "Split hero". Default: next letter.',
    ),
  note: noteSchema
    .optional()
    .describe("One line on the idea of this option, shown under its preview."),
  html: htmlSchema.describe(HTML_RULES),
});

function who(ctx: ToolContext) {
  return { userId: ctx.actor.userId, workspaceId: ctx.actor.workspaceId };
}

function author(ctx: ToolContext) {
  return { userId: ctx.actor.userId, via: ctx.actor.clientName };
}

function prototypeUrl(ctx: ToolContext, id: string) {
  return `${ctx.baseUrl}/p/${id}`;
}

function optionUrl(ctx: ToolContext, prototypeId: string, optionId: string) {
  return `${ctx.baseUrl}/p/${prototypeId}/o/${optionId}`;
}

const notFound = (what: string): ToolOutput => ({
  isError: true,
  text: `No ${what} with that id, or you have no access to it. Call list_prototypes.`,
});

const viewOnly: ToolOutput = {
  isError: true,
  text: "This prototype was shared with view access only. Ask its owner for an edit link, or make your own prototype.",
};

async function editable(ctx: ToolContext, prototypeId: string) {
  const found = await accessTo(ctx.db, prototypeId, who(ctx));
  if (!found) return { error: notFound("prototype") };
  if (!canEdit(found.access)) return { error: viewOnly };
  return { found };
}

function accessText(access: Access) {
  return access === "owner" ? "workspace" : `shared, ${access}`;
}

export const tools: McpTool[] = [
  defineTool({
    name: "get_design_rules",
    title: "Get design rules",
    description:
      "The rules every option must follow: how to write the HTML so people can tweak it, and the design quality rules. Call it once before you make options. Pass a topic to read one reference file.",
    write: false,
    input: z.object({
      topic: z
        .enum(Object.keys(RULE_TOPICS) as [keyof typeof RULE_TOPICS])
        .optional(),
    }),
    async run(_ctx, input) {
      return { text: composeDesignRules({ topic: input.topic }) };
    },
  }),

  defineTool({
    name: "list_prototypes",
    title: "List prototypes",
    description:
      "The prototypes of this workspace and the ones other people shared with this person, with their options (no HTML).",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const { own, shared } = await listPrototypes(ctx.db, who(ctx));
      const rows = [...own, ...shared].map((row) => ({
        id: row.id,
        title: row.title,
        access: accessText(row.access),
        url: prototypeUrl(ctx, row.id),
        options: row.options.map((item) => ({ id: item.id, name: item.name })),
      }));
      return {
        text:
          rows.length === 0
            ? "No prototypes yet. Make one with create_prototype."
            : `${rows.length} prototypes.`,
        data: rows,
      };
    },
  }),

  defineTool({
    name: "get_prototype",
    title: "Get a prototype",
    description:
      "A prototype's title, brief and options with their notes and versions. Call get_option for an option's HTML.",
    write: false,
    input: z.object({ prototype: prototypeField }),
    async run(ctx, input) {
      const found = await accessTo(ctx.db, input.prototype, who(ctx));
      if (!found) return notFound("prototype");
      const options = await optionsOf(ctx.db, [found.prototype.id]);
      return {
        text: `${found.prototype.title}: ${options.length} options.`,
        data: {
          id: found.prototype.id,
          title: found.prototype.title,
          brief: found.prototype.brief,
          access: accessText(found.access),
          url: prototypeUrl(ctx, found.prototype.id),
          options: options.map((item) => ({
            id: item.id,
            name: item.name,
            note: item.note,
            version: item.version,
            url: optionUrl(ctx, found.prototype.id, item.id),
          })),
        },
      };
    },
  }),

  defineTool({
    name: "get_option",
    title: "Get an option's HTML",
    description:
      "The full HTML of one option and its version. People may have tweaked it by hand since you wrote it: read it before you change it, and keep their spacing and order unless asked otherwise.",
    write: false,
    input: z.object({ option: optionField }),
    async run(ctx, input) {
      const found = await optionAccess(ctx.db, input.option, who(ctx));
      const row = found ? await getOption(ctx.db, input.option) : null;
      if (!row) return notFound("option");
      return {
        text: `${row.name}, version ${row.version}:\n\n${row.html}`,
        data: {
          id: row.id,
          name: row.name,
          note: row.note,
          version: row.version,
        },
      };
    },
  }),

  defineTool({
    name: "create_prototype",
    title: "Create a prototype",
    description: `Starts a prototype in this workspace, like "Hero for the spring campaign", with up to ${MAX_OPTIONS} options in one call. Make several clearly different options when the person asks for ideas; 3 to 5 is a good default. Give the person the URL afterwards.`,
    write: true,
    input: z.object({
      title: titleSchema,
      brief: briefSchema
        .optional()
        .describe(
          "What the person asked for, in their words. Shown above the options.",
        ),
      options: z.array(optionInput).max(MAX_OPTIONS).default([]),
    }),
    async run(ctx, input) {
      const created = await createPrototype(
        ctx.db,
        { title: input.title, brief: input.brief ?? "" },
        ctx.actor.userId,
        ctx.actor.workspaceId,
      );
      const added =
        input.options.length > 0
          ? await addOptions(ctx.db, created.id, input.options, author(ctx))
          : { ok: true as const, options: [] };
      const options = added.ok ? added.options : [];
      return {
        text: `Made "${created.title}" with ${options.length} options: ${prototypeUrl(ctx, created.id)}`,
        data: {
          id: created.id,
          url: prototypeUrl(ctx, created.id),
          options: options.map((item) => ({ id: item.id, name: item.name })),
        },
      };
    },
  }),

  defineTool({
    name: "add_options",
    title: "Add options",
    description:
      "Adds new HTML options to a prototype, for example more ideas or a variant of one option. To change an existing option use update_option.",
    write: true,
    input: z.object({
      prototype: prototypeField,
      options: z.array(optionInput).min(1).max(MAX_OPTIONS),
    }),
    async run(ctx, input) {
      const check = await editable(ctx, input.prototype);
      if (check.error) return check.error;
      const added = await addOptions(
        ctx.db,
        input.prototype,
        input.options,
        author(ctx),
      );
      if (!added.ok) return { isError: true, text: added.error };
      return {
        text: `Added ${added.options.length} options. Open: ${prototypeUrl(ctx, input.prototype)}`,
        data: added.options.map((item) => ({
          id: item.id,
          name: item.name,
          url: optionUrl(ctx, input.prototype, item.id),
        })),
      };
    },
  }),

  defineTool({
    name: "update_option",
    title: "Update an option",
    description:
      "Replaces an option's HTML (always the whole document), name or note. Pass base_version from get_option, so you do not overwrite a tweak someone made after you read it.",
    write: true,
    input: z.object({
      option: optionField,
      html: htmlSchema.optional().describe(HTML_RULES),
      name: optionNameSchema.optional(),
      note: noteSchema.optional(),
      base_version: z.number().int().optional(),
    }),
    async run(ctx, input) {
      const found = await optionAccess(ctx.db, input.option, who(ctx));
      if (!found) return notFound("option");
      if (!canEdit(found.access)) return viewOnly;
      const result = await saveOption(
        ctx.db,
        input.option,
        {
          html: input.html,
          name: input.name,
          note: input.note,
          baseVersion: input.base_version,
        },
        author(ctx),
      );
      if (!result.ok)
        return {
          isError: true,
          text: "Someone changed this option after you read it. Call get_option and apply your change to the new HTML.",
        };
      return {
        text: `Saved version ${result.version}: ${optionUrl(ctx, found.prototype.id, input.option)}`,
        data: { version: result.version },
      };
    },
  }),

  defineTool({
    name: "update_prototype",
    title: "Update a prototype",
    description: "Renames a prototype or rewrites its brief.",
    write: true,
    input: z.object({
      prototype: prototypeField,
      title: titleSchema.optional(),
      brief: briefSchema.optional(),
    }),
    async run(ctx, input) {
      const check = await editable(ctx, input.prototype);
      if (check.error) return check.error;
      await updatePrototype(ctx.db, input.prototype, {
        title: input.title,
        brief: input.brief,
      });
      return { text: "Saved." };
    },
  }),

  defineTool({
    name: "delete_option",
    title: "Delete an option",
    description:
      "Deletes one option for good. Only when the person asks for it.",
    write: true,
    input: z.object({ option: optionField }),
    async run(ctx, input) {
      const found = await optionAccess(ctx.db, input.option, who(ctx));
      if (!found) return notFound("option");
      if (!canEdit(found.access)) return viewOnly;
      await deleteOption(ctx.db, input.option);
      return { text: "Deleted." };
    },
  }),
];
