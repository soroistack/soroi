import type { ValidateProjectToken } from "~/features/project-pool/server/service";
import type { TRPCContext } from "~/platform/trpc";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { getUserEmails } from "~/features/accounts/server/service";
import { operatorCan } from "~/features/admin/server/operator-procedure";
import { recordEvent } from "~/features/audit/server/service";
import {
  quotaOverrideInput,
  setSpendLimitsInput,
} from "~/features/billing/billing";
import {
  getOperatorBillingView,
  setQuotaOverride,
  setSpendLimits,
} from "~/features/billing/server/service";
import {
  addProjectSchema,
  replaceProjectTokenSchema,
  updateProjectSchema,
} from "~/features/project-pool/project-pool";
import {
  addProject,
  countProjects,
  getProject,
  listProjects,
  replaceProjectToken,
  updateProject,
} from "~/features/project-pool/server/service";
import {
  countWorkspaces,
  getWorkspace,
  listAllWorkspaces,
  setWorkspaceStatus,
} from "~/features/workspaces/server/service";
import { createTRPCRouter, operatorProcedure } from "~/platform/trpc";
import { validateProjectToken } from "~/providers/hetzner/project-clients";

const projectIdSchema = z.object({ projectId: z.uuid() });
const workspaceIdSchema = z.object({ workspaceId: z.uuid() });

type FailedResult =
  | { reason: "name_taken" }
  | { reason: "not_found" }
  | { reason: "invalid_token"; message: string };

// The message never includes the token.
function projectError(result: FailedResult) {
  switch (result.reason) {
    case "name_taken":
      return new TRPCError({
        code: "CONFLICT",
        message: "A project with this name already exists.",
      });
    case "not_found":
      return new TRPCError({ code: "NOT_FOUND" });
    case "invalid_token":
      return new TRPCError({
        code: "BAD_REQUEST",
        message: `Hetzner did not accept this token: ${result.message}`,
      });
  }
}

function operatorActor(user: { id: string; email: string }) {
  return { type: "operator" as const, id: user.id, label: user.email };
}

function requestMeta(ctx: Pick<TRPCContext, "headers">) {
  return {
    ip: ctx.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    userAgent: ctx.headers.get("user-agent"),
  };
}

// validateToken is the seam for the Hetzner provider. It checks a token before Orbit stores it.
export function createAdminRouter(deps: {
  validateToken: ValidateProjectToken;
}) {
  return createTRPCRouter({
    overview: operatorProcedure.query(async ({ ctx }) => ({
      projects: await countProjects(ctx.db),
      workspaces: await countWorkspaces(ctx.db),
    })),

    projects: createTRPCRouter({
      list: operatorCan("projects.view").query(({ ctx }) =>
        listProjects(ctx.db),
      ),
      get: operatorCan("projects.view")
        .input(projectIdSchema)
        .query(async ({ ctx, input }) => {
          const project = await getProject(ctx.db, input.projectId);
          if (!project) throw new TRPCError({ code: "NOT_FOUND" });
          return project;
        }),
      add: operatorCan("projects.manage")
        .input(addProjectSchema)
        .mutation(async ({ ctx, input }) => {
          const result = await addProject(ctx.db, input, deps.validateToken);
          if (!result.ok) throw projectError(result);
          await recordEvent(ctx.db, {
            workspaceId: null,
            actor: operatorActor(ctx.user),
            type: "project.added",
            subject: {
              type: "project",
              id: result.project.id,
              label: result.project.name,
            },
            details: {
              purpose: result.project.purpose,
              maxWorkspaces: result.project.maxWorkspaces,
            },
            ...requestMeta(ctx),
          });
          return { id: result.project.id };
        }),
      update: operatorCan("projects.manage")
        .input(updateProjectSchema)
        .mutation(async ({ ctx, input }) => {
          const result = await updateProject(ctx.db, input);
          if (!result.ok) throw projectError(result);
          await recordEvent(ctx.db, {
            workspaceId: null,
            actor: operatorActor(ctx.user),
            type: "project.updated",
            subject: {
              type: "project",
              id: result.project.id,
              label: result.project.name,
            },
            details: {
              name: result.project.name,
              maxWorkspaces: result.project.maxWorkspaces,
              acceptsWorkspaces: result.project.acceptsWorkspaces,
            },
            ...requestMeta(ctx),
          });
          return { id: result.project.id };
        }),
      replaceToken: operatorCan("projects.manage")
        .input(replaceProjectTokenSchema)
        .mutation(async ({ ctx, input }) => {
          const result = await replaceProjectToken(
            ctx.db,
            input,
            deps.validateToken,
          );
          if (!result.ok) throw projectError(result);
          const project = await getProject(ctx.db, input.projectId);
          await recordEvent(ctx.db, {
            workspaceId: null,
            actor: operatorActor(ctx.user),
            type: "project.token_replaced",
            subject: {
              type: "project",
              id: input.projectId,
              label: project?.name ?? input.projectId,
            },
            ...requestMeta(ctx),
          });
          return { id: input.projectId };
        }),
    }),

    workspaces: createTRPCRouter({
      list: operatorCan("workspaces.view").query(async ({ ctx }) => {
        const workspaces = await listAllWorkspaces(ctx.db);
        const emails = await getUserEmails(
          ctx.db,
          workspaces.flatMap((workspace) =>
            workspace.ownerId ? [workspace.ownerId] : [],
          ),
        );
        const projectNames = new Map(
          (await listProjects(ctx.db)).map((project) => [
            project.id,
            project.name,
          ]),
        );
        return workspaces.map(
          ({ ownerId, hetznerProjectId, ...workspace }) => ({
            ...workspace,
            ownerEmail: ownerId ? (emails.get(ownerId) ?? null) : null,
            projectName: hetznerProjectId
              ? (projectNames.get(hetznerProjectId) ?? null)
              : null,
          }),
        );
      }),
      get: operatorCan("workspaces.view")
        .input(workspaceIdSchema)
        .query(async ({ ctx, input }) => {
          const workspace = await getWorkspace(ctx.db, input.workspaceId);
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          const emails = await getUserEmails(
            ctx.db,
            workspace.members.map((member) => member.userId),
          );
          const project = workspace.hetznerProjectId
            ? await getProject(ctx.db, workspace.hetznerProjectId)
            : null;
          return {
            id: workspace.id,
            name: workspace.name,
            status: workspace.status,
            createdAt: workspace.createdAt,
            project: project && { id: project.id, name: project.name },
            members: workspace.members.map((member) => ({
              ...member,
              email: emails.get(member.userId) ?? null,
            })),
          };
        }),
      suspend: operatorCan("workspaces.suspend")
        .input(workspaceIdSchema)
        .mutation(async ({ ctx, input }) => {
          const workspace = await setWorkspaceStatus(
            ctx.db,
            input.workspaceId,
            "suspended",
          );
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          await recordEvent(ctx.db, {
            workspaceId: workspace.id,
            actor: operatorActor(ctx.user),
            type: "workspace.suspended",
            subject: {
              type: "workspace",
              id: workspace.id,
              label: workspace.name,
            },
            ...requestMeta(ctx),
          });
          return { id: workspace.id, status: workspace.status };
        }),
      reactivate: operatorCan("workspaces.suspend")
        .input(workspaceIdSchema)
        .mutation(async ({ ctx, input }) => {
          const workspace = await setWorkspaceStatus(
            ctx.db,
            input.workspaceId,
            "active",
          );
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          await recordEvent(ctx.db, {
            workspaceId: workspace.id,
            actor: operatorActor(ctx.user),
            type: "workspace.reactivated",
            subject: {
              type: "workspace",
              id: workspace.id,
              label: workspace.name,
            },
            ...requestMeta(ctx),
          });
          return { id: workspace.id, status: workspace.status };
        }),
      billing: operatorCan("workspaces.view")
        .input(workspaceIdSchema)
        .query(async ({ ctx, input }) => {
          const workspace = await getWorkspace(ctx.db, input.workspaceId);
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          return getOperatorBillingView(ctx.db, workspace.id);
        }),
      setQuotaOverride: operatorCan("quotas.manage")
        .input(quotaOverrideInput)
        .mutation(async ({ ctx, input }) => {
          const { workspaceId, ...override } = input;
          const workspace = await getWorkspace(ctx.db, workspaceId);
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          const quotas = await setQuotaOverride(ctx.db, {
            workspace,
            override,
            actor: operatorActor(ctx.user),
          });
          return { limits: quotas.limits };
        }),
      setSpendLimits: operatorCan("quotas.manage")
        .input(setSpendLimitsInput)
        .mutation(async ({ ctx, input }) => {
          const workspace = await getWorkspace(ctx.db, input.workspaceId);
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          const result = await setSpendLimits(ctx.db, {
            workspace,
            spendCapCents: input.spendCapCents,
            capCeilingCents: input.capCeilingCents,
            actor: operatorActor(ctx.user),
          });
          if (!result.ok) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "The spend cap cannot be above the ceiling.",
            });
          }
          return {
            spendCapCents: result.billing.spendCapCents,
            capCeilingCents: result.billing.capCeilingCents,
          };
        }),
    }),
  });
}

export const adminRouter = createAdminRouter({
  validateToken: validateProjectToken,
});
