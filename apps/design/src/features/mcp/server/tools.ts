import type { TokenActor } from "~/features/api-tokens/server/service";
import type { DesignDocument, NodeProps, Op } from "~/features/design/design";
import type { Finding } from "~/features/middleware/design-lint";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  generateNodeCode,
  generateProjectCode,
} from "~/features/codegen/codegen";
import {
  nodePropsSchema,
  textStyleValueSchema,
  tokenNameSchema,
} from "~/features/design/design";
import { getDocument, listChanges } from "~/features/design/server/queries";
import {
  childrenOf,
  inputToOps,
  nodeInputSchema,
  nodeToInput,
} from "~/features/design/tree";
import { writeThroughMiddleware } from "~/features/mcp/server/mcp-write";
import { isBannedFont, lintDesign } from "~/features/middleware/design-lint";
import {
  composeDesignRules,
  RULE_TOPICS,
} from "~/features/middleware/design-rules";
import {
  createProjectSchema,
  slugFromName,
} from "~/features/projects/projects";
import {
  createProject,
  getProjectBySlug,
  listProjects,
} from "~/features/projects/server/service";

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

const projectField = z
  .string()
  .describe("The project slug, from list_projects.");
const messageField = z
  .string()
  .trim()
  .min(3)
  .max(500)
  .describe(
    "What changed and why, with the task id when there is one. People read it in the change log.",
  );

async function loadProject(ctx: ToolContext, slug: string) {
  return getProjectBySlug(ctx.db, slug, ctx.token.workspaceId);
}

const notFound = (slug: string): ToolOutput => ({
  isError: true,
  text: `No project "${slug}". Call list_projects for the slugs.`,
});

function editorUrl(ctx: ToolContext, slug: string, nodeId?: string) {
  return `${ctx.baseUrl}/p/${slug}${nodeId ? `?node=${nodeId}` : ""}`;
}

function writeOutput(
  result: Awaited<ReturnType<typeof writeThroughMiddleware>>,
  success: string,
  data: Record<string, unknown>,
): ToolOutput {
  if (!result.ok) {
    return {
      isError: true,
      text: result.error,
      data:
        result.findings.length > 0 ? { errors: result.findings } : undefined,
    };
  }
  const warnings = formatFindings(result.warnings);
  return {
    text: `${success}${warnings ? `\n\nDesign rule warnings. Fix them unless the team rules say otherwise:\n${warnings}` : ""}`,
    data: { ...data, version: result.version },
  };
}

function formatFindings(findings: Finding[]) {
  return findings
    .map((finding) => `- [${finding.rule}] ${finding.message}`)
    .join("\n");
}

function summarize(doc: DesignDocument) {
  const screens = doc.pages.flatMap((page) =>
    childrenOf(doc.nodes, null, page.id)
      .filter((node) => node.type === "frame" && !node.props.isComponent)
      .map((node) => ({
        id: node.id,
        name: node.name,
        pageId: page.id,
        width: node.width,
        height: node.height,
      })),
  );
  const components = doc.nodes
    .filter((node) => node.props.isComponent)
    .map((node) => ({
      id: node.id,
      name: node.name,
      description: node.props.description ?? null,
      width: node.width,
      height: node.height,
      instances: doc.nodes.filter(
        (other) => other.props.componentId === node.id,
      ).length,
      texts: doc.nodes
        .filter((other) => other.parentId === node.id && other.type === "text")
        .map((text) => ({
          id: text.id,
          name: text.name,
          content: text.props.content,
        })),
    }));
  return {
    pages: doc.pages.map((page) => ({ id: page.id, name: page.name })),
    screens,
    components,
    colors: Object.fromEntries(
      doc.tokens
        .filter((token) => token.kind === "color")
        .map((token) => [token.name, token.value]),
    ),
    textStyles: Object.fromEntries(
      doc.tokens
        .filter((token) => token.kind === "text")
        .map((token) => [token.name, token.value]),
    ),
  };
}

const nodeUpdateSchema = nodePropsSchema.partial().extend({
  id: z.string(),
  name: z.string().trim().min(1).max(120).optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().min(0).optional(),
  height: z.number().min(0).optional(),
  parentId: z
    .string()
    .nullable()
    .optional()
    .describe("Move the layer into this frame. null puts it on the page."),
  unset: z
    .array(z.string())
    .optional()
    .describe('Props to remove, e.g. ["fill", "stroke"].'),
});

const NODE_FORMAT = `A node is { type: "frame" | "rect" | "ellipse" | "text" | "instance" | "icon" | "image", name, x, y, width, height, children? } plus props:
fill, stroke {color,width}, radius, opacity (0..1), shadow ("sm"|"md"|"lg"), clip,
layout { mode: "row"|"column", gap, padding [top,right,bottom,left], align: "start"|"center"|"end"|"stretch", justify: "start"|"center"|"end"|"between", wrap },
sizing { w, h: "fixed"|"fill"|"hug" } (inside an auto layout parent),
text: content, color, fontFamily (a Google Fonts family), fontSize (px), fontWeight, lineHeight (multiple), letterSpacing (em), textAlign, textStyle (a text style token name),
instance: componentId, overrides { [textNodeIdInComponent]: { content } },
icon: icon (a lucide name like "shopping-bag"), color, strokeWidth; codegen imports it from lucide-react,
image: src (an https URL), alt (always say what it shows), fit ("cover"|"contain"),
hidden, locked.
Colors are "#rrggbb" or a color token like "$ink". Only frames hold children. x and y are relative to the parent and ignored inside auto layout.`;

export const tools: McpTool[] = [
  defineTool({
    name: "get_design_rules",
    title: "Get design rules",
    description:
      "The design rules for a project: Kata's house rules, the frontend god mode skill and the team's own rules. Call it before you design anything. Pass a topic to read one of the skill's reference files.",
    write: false,
    input: z.object({
      project: projectField,
      topic: z
        .enum(Object.keys(RULE_TOPICS) as [keyof typeof RULE_TOPICS])
        .optional(),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      return {
        text: composeDesignRules({
          godMode: found.godMode,
          teamRules: found.designRules,
          topic: input.topic,
        }),
      };
    },
  }),

  defineTool({
    name: "list_projects",
    title: "List projects",
    description:
      "Every design project with its slug, screen count and component count.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const projects = await listProjects(ctx.db, ctx.token.workspaceId);
      return {
        text: `${projects.length} projects.`,
        data: projects.map(({ slug, name, screens, components }) => ({
          slug,
          name,
          screens,
          components,
        })),
      };
    },
  }),

  defineTool({
    name: "create_project",
    title: "Create project",
    description: "Makes a new design project with one empty page.",
    write: true,
    input: z.object({
      name: z.string().trim().min(1).max(80),
      slug: z.string().optional(),
    }),
    async run(ctx, input) {
      const parsed = createProjectSchema.safeParse({
        name: input.name,
        slug: input.slug ?? slugFromName(input.name),
      });
      if (!parsed.success)
        return {
          isError: true,
          text: parsed.error.issues[0]?.message ?? "Invalid name.",
        };
      const result = await createProject(
        ctx.db,
        parsed.data,
        ctx.token.userId,
        ctx.token.workspaceId,
      );
      if (!result.ok)
        return {
          isError: true,
          text: `The slug "${parsed.data.slug}" is taken.`,
        };
      return {
        text: `Made project ${parsed.data.name}. Read the design rules next with get_design_rules.`,
        data: {
          slug: parsed.data.slug,
          pageId: result.pageId,
          url: editorUrl(ctx, parsed.data.slug),
        },
      };
    },
  }),

  defineTool({
    name: "get_project",
    title: "Get project overview",
    description:
      "The unified overview of a project: pages, screens (top-level frames), components with their text layers, color tokens and text styles. Start here.",
    write: false,
    input: z.object({ project: projectField }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const doc = await getDocument(ctx.db, found.id);
      const changes = await listChanges(ctx.db, found.id, 5);
      return {
        text: `${found.name}. Open it at ${editorUrl(ctx, found.slug)}`,
        data: { ...summarize(doc), recentChanges: changes },
      };
    },
  }),

  defineTool({
    name: "get_nodes",
    title: "Get layers",
    description: `Reads layers as a tree in the same format create_nodes takes. Pass id for one layer and its children, or pageId for a page's top-level layers. ${NODE_FORMAT}`,
    write: false,
    input: z.object({
      project: projectField,
      id: z.string().optional(),
      pageId: z.string().optional(),
      depth: z.number().int().min(0).max(20).default(4),
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const doc = await getDocument(ctx.db, found.id);
      if (input.id) {
        const node = doc.nodes.find((item) => item.id === input.id);
        if (!node) return { isError: true, text: `No layer ${input.id}.` };
        return {
          text: node.name,
          data: nodeToInput(doc.nodes, node, input.depth),
        };
      }
      const pageId = input.pageId ?? doc.pages[0]?.id;
      const roots = childrenOf(doc.nodes, null, pageId);
      return {
        text: `${roots.length} top-level layers.`,
        data: roots.map((node) => nodeToInput(doc.nodes, node, input.depth)),
      };
    },
  }),

  defineTool({
    name: "create_nodes",
    title: "Create layers",
    description: `Adds layers, with nested children. Without parentId they go on the page; give top-level frames an x so they do not overlap. The design rules lint every layer: errors stop the write, warnings come back. ${NODE_FORMAT}`,
    write: true,
    input: z.object({
      project: projectField,
      pageId: z
        .string()
        .optional()
        .describe("Defaults to the parent's page, or the first page."),
      parentId: z.string().optional().describe("A frame to put the layers in."),
      nodes: z.array(nodeInputSchema).min(1).max(200),
      message: messageField,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      let ids: string[] = [];
      let created = 0;
      const result = await writeThroughMiddleware(ctx.db, {
        project: found,
        token: ctx.token,
        message: input.message,
        buildOps(doc) {
          const parent = input.parentId
            ? doc.nodes.find((node) => node.id === input.parentId)
            : undefined;
          if (input.parentId && !parent)
            return { error: `No layer ${input.parentId}.` };
          const pageId = parent?.pageId ?? input.pageId ?? doc.pages[0]?.id;
          if (!pageId) return { error: "The project has no page." };
          const siblings = childrenOf(
            doc.nodes,
            input.parentId ?? null,
            pageId,
          );
          const built = inputToOps(input.nodes, {
            pageId,
            parentId: input.parentId ?? null,
            startPosition: (siblings.at(-1)?.position ?? -1) + 1,
          });
          ids = built.ids;
          created = built.ops.length;
          return built.ops;
        },
      });
      return writeOutput(result, `Added ${created} layers.`, {
        ids,
        url: editorUrl(ctx, found.slug, ids[0]),
      });
    },
  }),

  defineTool({
    name: "update_nodes",
    title: "Update layers",
    description:
      "Changes layers. Send only the fields to change; props merge into the layer. Use unset to remove props. The design rules lint the changed layers.",
    write: true,
    input: z.object({
      project: projectField,
      updates: z.array(nodeUpdateSchema).min(1).max(500),
      message: messageField,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const result = await writeThroughMiddleware(ctx.db, {
        project: found,
        token: ctx.token,
        message: input.message,
        buildOps(doc) {
          const ops: Op[] = [];
          for (const update of input.updates) {
            const current = doc.nodes.find((node) => node.id === update.id);
            if (!current) return { error: `No layer ${update.id}.` };
            const { id, name, x, y, width, height, parentId, unset, ...props } =
              update;
            const merged: Record<string, unknown> = {
              ...current.props,
              ...stripUndefined(props),
            };
            for (const key of unset ?? []) delete merged[key];
            const patch: Record<string, unknown> = stripUndefined({
              name,
              x,
              y,
              width,
              height,
            });
            if (parentId !== undefined) patch.parentId = parentId;
            patch.props = merged as NodeProps;
            ops.push({ op: "update", id, patch });
          }
          return ops;
        },
      });
      return writeOutput(result, `Updated ${input.updates.length} layers.`, {});
    },
  }),

  defineTool({
    name: "delete_nodes",
    title: "Delete layers",
    description: "Deletes layers and everything inside them.",
    write: true,
    input: z.object({
      project: projectField,
      ids: z.array(z.string()).min(1).max(500),
      message: messageField,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const result = await writeThroughMiddleware(ctx.db, {
        project: found,
        token: ctx.token,
        message: input.message,
        buildOps: () => input.ids.map((id) => ({ op: "delete" as const, id })),
      });
      return writeOutput(result, `Deleted ${input.ids.length} layers.`, {});
    },
  }),

  defineTool({
    name: "set_tokens",
    title: "Set tokens",
    description:
      'Adds or changes color tokens and text styles. Layers use colors as "$name" and text styles by name. Codegen turns them into the Tailwind theme.',
    write: true,
    input: z.object({
      project: projectField,
      colors: z
        .record(tokenNameSchema, z.string().regex(/^#[0-9a-fA-F]{6}$/))
        .optional(),
      textStyles: z.record(tokenNameSchema, textStyleValueSchema).optional(),
      remove: z
        .array(z.object({ kind: z.enum(["color", "text"]), name: z.string() }))
        .optional(),
      message: messageField,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const ops: Op[] = [
        ...Object.entries(input.colors ?? {}).map(([name, value]): Op => ({
          op: "setToken",
          token: { kind: "color", name, value },
        })),
        ...Object.entries(input.textStyles ?? {}).map(([name, value]): Op => ({
          op: "setToken",
          token: { kind: "text", name, value },
        })),
        ...(input.remove ?? []).map((item): Op => ({
          op: "deleteToken",
          kind: item.kind,
          name: item.name,
        })),
      ];
      if (ops.length === 0)
        return { isError: true, text: "Send colors, textStyles or remove." };
      const banned = found.godMode
        ? Object.entries(input.textStyles ?? {}).filter(([, value]) =>
            isBannedFont(value.fontFamily),
          )
        : [];
      if (banned.length > 0)
        return {
          isError: true,
          text: `Banned AI-default font in text style ${banned.map(([name]) => name).join(", ")}. Pick a face with a reason.`,
        };
      const result = await writeThroughMiddleware(ctx.db, {
        project: found,
        token: ctx.token,
        message: input.message,
        buildOps: () => ops,
      });
      return writeOutput(result, `Saved ${ops.length} token changes.`, {});
    },
  }),

  defineTool({
    name: "make_component",
    title: "Make component",
    description:
      'Turns a frame into a main component. Place it elsewhere with create_nodes and type "instance" with componentId. Text layers inside become props in the generated React code.',
    write: true,
    input: z.object({
      project: projectField,
      id: z.string(),
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().max(2000).optional(),
      message: messageField,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const result = await writeThroughMiddleware(ctx.db, {
        project: found,
        token: ctx.token,
        message: input.message,
        buildOps(doc) {
          const current = doc.nodes.find((node) => node.id === input.id);
          if (!current) return { error: `No layer ${input.id}.` };
          if (current.type !== "frame")
            return { error: "Only frames can become components." };
          return [
            {
              op: "update",
              id: current.id,
              patch: {
                ...(input.name ? { name: input.name } : {}),
                props: {
                  ...current.props,
                  isComponent: true,
                  ...(input.description
                    ? { description: input.description }
                    : {}),
                },
              },
            },
          ];
        },
      });
      return writeOutput(result, "Made the component.", { id: input.id });
    },
  }),

  defineTool({
    name: "add_page",
    title: "Add page",
    description: "Adds a page to the project.",
    write: true,
    input: z.object({
      project: projectField,
      name: z.string().trim().min(1).max(80),
      message: messageField,
    }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const id = crypto.randomUUID();
      const result = await writeThroughMiddleware(ctx.db, {
        project: found,
        token: ctx.token,
        message: input.message,
        buildOps: () => [{ op: "createPage", id, name: input.name }],
      });
      return writeOutput(result, `Added page ${input.name}.`, { pageId: id });
    },
  }),

  defineTool({
    name: "get_code",
    title: "Get React + Tailwind code",
    description:
      "React components with Tailwind v4 classes, and theme.css with the tokens. Pass id for one layer or component, or nothing for the whole project. One component per file.",
    write: false,
    input: z.object({ project: projectField, id: z.string().optional() }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const doc = await getDocument(ctx.db, found.id);
      const result = input.id
        ? generateNodeCode(doc, input.id)
        : generateProjectCode(doc);
      if (!result) return { isError: true, text: `No layer ${input.id}.` };
      const files = result.files
        .map((file) => `// ${file.path}\n${file.content}`)
        .join("\n");
      const raw =
        result.rawColors.length > 0
          ? `\n\nThese colors are not tokens and came out as arbitrary values: ${result.rawColors.join(", ")}. Add them with set_tokens.`
          : "";
      return { text: `${files}${raw}` };
    },
  }),

  defineTool({
    name: "check_design",
    title: "Check design",
    description:
      "Runs the design rule checks on the whole project and lists every error and warning.",
    write: false,
    input: z.object({ project: projectField }),
    async run(ctx, input) {
      const found = await loadProject(ctx, input.project);
      if (!found) return notFound(input.project);
      const findings = lintDesign(await getDocument(ctx.db, found.id));
      return {
        text: findings.length === 0 ? "No findings." : formatFindings(findings),
      };
    },
  }),
];

function stripUndefined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  ) as Partial<T>;
}
