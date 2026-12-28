import type { ProjectRow } from "~/features/projects/server/service";
import type { Actor } from "~/platform/actor";
import type { Db } from "~/platform/db";
import { z } from "zod/v4";
import { endpointKey } from "~/features/api-doc/api-doc";
import { outlineOf } from "~/features/api-doc/outline";
import { FORMAT } from "~/features/mcp/server/format";
import {
  createProject,
  findProject,
  listProjects,
  patchDoc,
} from "~/features/projects/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor extends Actor {
  canWrite: boolean;
  clientName: string;
}

export interface ToolContext {
  db: Db;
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

function defineTool<TInput>(tool: McpTool<TInput>): McpTool<TInput> {
  return tool;
}

const projectId = z.uuid().describe("The id from list_projects");
const description = z.record(z.string(), z.unknown());

const link = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;

function savedText(ctx: ToolContext, row: ProjectRow) {
  const waiting = row.newKeys.length
    ? ` ${row.newKeys.length} new parts are not on the public page yet. The owner adds them at ${link(ctx, row.id)}/public`
    : "";
  return `Saved "${row.name}" as version ${row.version}: ${row.doc.endpoints?.length ?? 0} endpoints and ${row.doc.flows?.length ?? 0} flows. ${link(ctx, row.id)}${waiting}`;
}

export const tools: McpTool[] = [
  defineTool({
    name: "list_projects",
    title: "List API projects",
    description:
      "Lists the API projects of the workspace: name, size, when they changed and the address of the public page, if it is on.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const projects = await listProjects(ctx.db, ctx.actor);
      return {
        text: `${projects.length} API projects. ${ctx.baseUrl}`,
        data: projects.map((item) => ({
          id: item.id,
          name: item.name,
          about: item.about,
          endpoints: item.endpoints,
          flows: item.flows,
          updatedAt: item.updatedAt.toISOString(),
          url: link(ctx, item.id),
          publicUrl: item.published ? `${ctx.baseUrl}/${item.slug}` : null,
        })),
      };
    },
  }),
  defineTool({
    name: "get_project",
    title: "Read an API",
    description:
      "Reads the description of an API. Without endpoints and flows it gives the list of them and the servers, headers and values. Name the ones you need to read them in full.",
    write: false,
    input: z.object({
      project: projectId,
      endpoints: z
        .array(z.string())
        .optional()
        .describe('Endpoints to read in full, like "POST /orders"'),
      flows: z
        .array(z.string())
        .optional()
        .describe("Ids of flows to read in full"),
    }),
    async run(ctx, input) {
      const row = await findProject(ctx.db, ctx.actor, input.project);
      const { endpoints = [], flows = [], ...rest } = row.doc;
      if (!input.endpoints && !input.flows) {
        const outline = outlineOf(row.doc);
        return {
          text: `"${row.name}", version ${row.version}. ${link(ctx, row.id)}`,
          data: {
            ...rest,
            groups: outline.groups.map((group) => ({
              name: group.name,
              endpoints: group.endpoints.map(
                (item) => `${item.key}${item.name ? `: ${item.name}` : ""}`,
              ),
            })),
            flows: outline.flows,
          },
        };
      }
      return {
        text: `"${row.name}", version ${row.version}. ${link(ctx, row.id)}`,
        data: {
          endpoints: endpoints.filter((item) =>
            input.endpoints?.includes(endpointKey(item)),
          ),
          flows: flows.filter((item) => input.flows?.includes(item.id)),
        },
      };
    },
  }),
  defineTool({
    name: "create_project",
    title: "Add an API",
    description: `Makes a new API project from a description. Call list_projects first: the API may be there already. The project is for the team. Only a person can turn on its public page.\n\n${FORMAT}`,
    write: true,
    input: z.object({
      api: description.describe("The description, with name"),
    }),
    async run(ctx, input) {
      const row = await createProject(ctx.db, ctx.actor, input.api, "agent");
      return { text: savedText(ctx, row), data: { project: row.id } };
    },
  }),
  defineTool({
    name: "save_project",
    title: "Save changes to an API",
    description: `Saves the parts of a description that changed. An endpoint or flow you send replaces the whole old one, the others stay. Put what is gone from the code in "remove". For a big API save group by group. If the public page is on, changes to the endpoints on it show there at once, and new endpoints wait for the owner.\n\n${FORMAT}`,
    write: true,
    input: z.object({
      project: projectId,
      api: description.describe("Only the parts that changed"),
    }),
    async run(ctx, input) {
      const row = await patchDoc(
        ctx.db,
        ctx.actor,
        input.project,
        input.api,
        "agent",
      );
      return { text: savedText(ctx, row) };
    },
  }),
];
