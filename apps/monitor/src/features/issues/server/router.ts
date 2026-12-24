import { TRPCError } from "@trpc/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod/v4";
import { ingestEvent } from "~/features/events/server/ingest";
import { buildAiPrompt } from "~/features/issues/ai-prompt";
import { ISSUE_TABS } from "~/features/issues/issue-tabs";
import {
  getIssue,
  issueCounts,
  listEnvironments,
  listIssues,
} from "~/features/issues/server/queries";
import { listReports } from "~/features/reports/server/reports";
import { event, issue, project } from "~/platform/schema";
import {
  createTRPCRouter,
  memberProcedure,
  projectProcedure,
} from "~/platform/trpc";

export const issuesRouter = createTRPCRouter({
  list: projectProcedure
    .input(
      z.object({
        tab: z.enum(ISSUE_TABS).default("inbox"),
        query: z.string().max(200).optional(),
        environment: z.string().max(60).optional(),
      }),
    )
    .query(({ ctx, input }) => {
      const now = new Date();
      const scope = { projectId: ctx.project.id };
      return {
        now,
        issues: listIssues(ctx.db, scope, input, now),
        counts: issueCounts(ctx.db, scope, input.environment),
        environments: listEnvironments(ctx.db, scope),
      };
    }),

  listAll: memberProcedure
    .input(
      z.object({
        tab: z.enum(ISSUE_TABS).default("inbox"),
        query: z.string().max(200).optional(),
        environment: z.string().max(60).optional(),
      }),
    )
    .query(({ ctx, input }) => {
      const now = new Date();
      const scope = { workspaceId: ctx.workspaceId };
      const projectCount = ctx.db
        .select({ count: sql<number>`count(*)` })
        .from(project)
        .where(eq(project.workspaceId, ctx.workspaceId))
        .get();
      return {
        now,
        issues: listIssues(ctx.db, scope, input, now),
        counts: issueCounts(ctx.db, scope, input.environment),
        environments: listEnvironments(ctx.db, scope),
        reports: listReports(ctx.db, scope, 5),
        projectCount: projectCount?.count ?? 0,
      };
    }),

  get: projectProcedure
    .input(
      z.object({ issueId: z.number().int(), eventId: z.string().optional() }),
    )
    .query(({ ctx, input }) => {
      const now = new Date();
      const detail = getIssue(
        ctx.db,
        ctx.project.id,
        input.issueId,
        input.eventId,
        now,
      );
      if (!detail)
        throw new TRPCError({ code: "NOT_FOUND", message: "Issue not found." });
      return { ...detail, now, prompt: buildAiPrompt(detail) };
    }),

  // Soroi Issues links a bug report to the last error by its event id alone.
  byEvent: memberProcedure
    .input(z.object({ eventId: z.string().max(64) }))
    .query(({ ctx, input }) => {
      const found = ctx.db
        .select({ project: event.projectId, issueId: event.issueId })
        .from(event)
        .innerJoin(project, eq(project.id, event.projectId))
        .where(
          and(
            eq(event.id, input.eventId),
            eq(project.workspaceId, ctx.workspaceId),
          ),
        )
        .get();
      if (!found)
        throw new TRPCError({ code: "NOT_FOUND", message: "Event not found." });
      return found;
    }),

  setStatus: projectProcedure
    .input(
      z.object({
        issueId: z.number().int(),
        status: z.enum(["new", "resolved", "ignored"]),
      }),
    )
    .mutation(({ ctx, input }) => {
      ctx.db
        .update(issue)
        .set({
          status: input.status,
          resolvedAt: input.status === "resolved" ? new Date() : null,
        })
        .where(
          and(eq(issue.id, input.issueId), eq(issue.projectId, ctx.project.id)),
        )
        .run();
    }),

  sendTestEvent: projectProcedure.mutation(({ ctx }) =>
    ingestEvent(ctx.db, ctx.project.id, {
      eventId: crypto.randomUUID().replaceAll("-", ""),
      platform: "test",
      sdk: null,
      level: "error",
      timestamp: new Date(),
      release: null,
      environment: "test",
      message: null,
      exception: {
        type: "SoroiTestError",
        message:
          "This is a test event from the setup page. Resolve it any time.",
        frames: [],
      },
      request: null,
      user: null,
      tags: {},
      breadcrumbs: [],
    }),
  ),
});
