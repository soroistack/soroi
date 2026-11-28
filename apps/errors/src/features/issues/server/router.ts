import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { ingestEvent } from "~/features/events/server/ingest";
import { buildAiPrompt } from "~/features/issues/ai-prompt";
import { ISSUE_TABS } from "~/features/issues/issue-tabs";
import { getIssue, listIssues } from "~/features/issues/server/queries";
import { issue } from "~/platform/schema";
import { createTRPCRouter, projectProcedure } from "~/platform/trpc";

export const issuesRouter = createTRPCRouter({
  list: projectProcedure
    .input(
      z.object({
        tab: z.enum(ISSUE_TABS).default("inbox"),
        query: z.string().max(200).optional(),
      }),
    )
    .query(({ ctx, input }) => {
      const now = new Date();
      return { now, issues: listIssues(ctx.db, ctx.project.id, input, now) };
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
        type: "HibiTestError",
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
