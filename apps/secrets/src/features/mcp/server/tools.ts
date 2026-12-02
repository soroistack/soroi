import { randomUUID } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { logActivity } from "~/features/activity/server/log";
import {
  cleanSecret,
  KINDS,
  SECRET_KINDS,
  secretInput,
} from "~/features/secrets/secret-kinds";
import { openFields, sealFields } from "~/features/secrets/server/sealing";
import { project, projectAccess, secret } from "~/platform/schema";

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

const fail = (text: string): ToolOutput => ({ isError: true, text });

const projectUrl = (ctx: ToolContext, id: string) => `${ctx.baseUrl}/p/${id}`;

// The projects the person has an active grant for. Like projectProcedure, admin status alone opens nothing.
function grantedProjects(ctx: ToolContext) {
  return ctx.db
    .select({ project, canEdit: projectAccess.canEdit })
    .from(project)
    .innerJoin(
      projectAccess,
      and(
        eq(projectAccess.projectId, project.id),
        eq(projectAccess.userId, ctx.actor.userId),
        isNull(projectAccess.revokedAt),
      ),
    )
    .where(eq(project.workspaceId, ctx.actor.workspaceId))
    .orderBy(asc(project.name));
}

async function projectByRef(ctx: ToolContext, ref: string) {
  const rows = await grantedProjects(ctx);
  const wanted = ref.trim().toLowerCase();
  return (
    rows.find((row) => row.project.id === ref.trim()) ??
    rows.find((row) => row.project.name.toLowerCase() === wanted)
  );
}

async function secretByRef(ctx: ToolContext, projectId: string, ref: string) {
  const rows = await ctx.db
    .select()
    .from(secret)
    .where(eq(secret.projectId, projectId))
    .orderBy(asc(secret.name));
  const wanted = ref.trim().toLowerCase();
  return (
    rows.find((row) => row.id === ref.trim()) ??
    rows.find((row) => row.name.toLowerCase() === wanted)
  );
}

const noProject = (ref: string) =>
  fail(
    `No project "${ref}" that you can open. Call list_projects. An admin gives access in Secrets.`,
  );

const projectRef = z.string().min(1).describe("Project name or id.");
const secretRef = z.string().min(1).describe("Secret name or id.");

const fieldsHelp = SECRET_KINDS.map(
  (kind) =>
    `${kind}: ${KINDS[kind].hidden.map((field) => field.key).join(", ")}`,
).join("; ");

export const tools: McpTool[] = [
  defineTool({
    name: "list_projects",
    title: "List projects",
    description:
      "Lists the projects whose secrets the person can open, and whether they can change them.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const rows = await grantedProjects(ctx);
      return {
        text:
          rows.length === 0
            ? "No projects you can open."
            : `${rows.length} project${rows.length === 1 ? "" : "s"}.`,
        data:
          rows.length === 0
            ? undefined
            : rows.map((row) => ({
                id: row.project.id,
                name: row.project.name,
                canEdit: row.canEdit,
                url: projectUrl(ctx, row.project.id),
              })),
      };
    },
  }),
  defineTool({
    name: "list_secrets",
    title: "List secrets",
    description:
      "Lists the secrets of a project with their kind, URL and username. Hidden values stay hidden; use reveal_secret.",
    write: false,
    input: z.object({ project: projectRef }),
    run: async (ctx, input) => {
      const granted = await projectByRef(ctx, input.project);
      if (!granted) return noProject(input.project);
      const rows = await ctx.db
        .select({
          id: secret.id,
          kind: secret.kind,
          name: secret.name,
          url: secret.url,
          username: secret.username,
          updatedAt: secret.updatedAt,
        })
        .from(secret)
        .where(eq(secret.projectId, granted.project.id))
        .orderBy(asc(secret.name));
      return {
        text: `${rows.length} secret${rows.length === 1 ? "" : "s"} in ${granted.project.name}.`,
        data: rows.length === 0 ? undefined : rows,
      };
    },
  }),
  defineTool({
    name: "reveal_secret",
    title: "Reveal secret",
    description:
      "Returns the hidden values of one secret. The project's activity log shows that the person revealed it to an AI agent. Reveal only what the task needs, and never print values the user did not ask to see.",
    write: false,
    input: z.object({ project: projectRef, secret: secretRef }),
    run: async (ctx, input) => {
      const granted = await projectByRef(ctx, input.project);
      if (!granted) return noProject(input.project);
      const found = await secretByRef(ctx, granted.project.id, input.secret);
      if (!found)
        return fail(`No secret "${input.secret}" in ${granted.project.name}.`);
      const fields = openFields(granted.project, found.id, found.sealed);
      await logActivity(ctx.db, {
        workspaceId: ctx.actor.workspaceId,
        projectId: granted.project.id,
        secretId: found.id,
        actorId: ctx.actor.userId,
        action: "secret.agent_reveal",
        label: found.name,
        ip: null,
      });
      return {
        text: `${found.name} (${found.kind}).`,
        data: {
          name: found.name,
          kind: found.kind,
          url: found.url,
          username: found.username,
          fields,
        },
      };
    },
  }),
  defineTool({
    name: "save_secret",
    title: "Add or change a secret",
    description: `Adds a secret, or changes the one with this name. Hidden values go in fields, by kind (${fieldsHelp}). When changing, fields you leave out keep their value.`,
    write: true,
    input: z.object({
      project: projectRef,
      kind: z.enum(SECRET_KINDS),
      name: z.string().trim().min(1).max(120),
      url: z.string().trim().max(500).optional(),
      username: z.string().trim().max(200).optional(),
      fields: z.record(z.string(), z.string().max(20_000)).default({}),
    }),
    run: async (ctx, input) => {
      const granted = await projectByRef(ctx, input.project);
      if (!granted) return noProject(input.project);
      if (!granted.canEdit) {
        return fail(`You can read ${granted.project.name}, but not change it.`);
      }
      const found = await secretByRef(ctx, granted.project.id, input.name);
      const before = found
        ? openFields(granted.project, found.id, found.sealed)
        : {};
      const parsed = secretInput.safeParse({
        kind: input.kind,
        name: found?.name ?? input.name,
        url: input.url ?? found?.url ?? undefined,
        username: input.username ?? found?.username ?? undefined,
        fields: { ...before, ...input.fields },
      });
      if (!parsed.success) {
        return fail(
          parsed.error.issues.map((issue) => issue.message).join(" "),
        );
      }
      const clean = cleanSecret(parsed.data);
      const id = found?.id ?? randomUUID();
      const sealed = sealFields(granted.project, id, clean.fields);
      const now = new Date();
      await ctx.db.transaction(async (tx) => {
        if (found) {
          // Only a change of a hidden value counts as a rotation.
          const valueChanged =
            JSON.stringify(before) !== JSON.stringify(clean.fields);
          await tx
            .update(secret)
            .set({
              kind: clean.kind,
              name: clean.name,
              url: clean.url,
              username: clean.username,
              sealed,
              updatedBy: ctx.actor.userId,
              updatedAt: now,
              ...(valueChanged ? { valueChangedAt: now } : {}),
            })
            .where(eq(secret.id, found.id));
        } else {
          await tx.insert(secret).values({
            id,
            projectId: granted.project.id,
            kind: clean.kind,
            name: clean.name,
            url: clean.url,
            username: clean.username,
            sealed,
            createdBy: ctx.actor.userId,
            updatedBy: ctx.actor.userId,
          });
        }
        await logActivity(tx, {
          workspaceId: ctx.actor.workspaceId,
          projectId: granted.project.id,
          secretId: id,
          actorId: ctx.actor.userId,
          action: found ? "secret.update" : "secret.create",
          label: clean.name,
          ip: null,
        });
      });
      return {
        text: `${found ? "Changed" : "Added"} ${clean.name}. Open ${projectUrl(ctx, granted.project.id)}`,
      };
    },
  }),
];
