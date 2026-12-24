import type { Db } from "~/platform/db";
import type { StatusDbOrTx } from "~/platform/postgres";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { PLATFORM_IDS } from "~/features/docs/platform-ids";
import { buildAiPrompt } from "~/features/issues/ai-prompt";
import { ISSUE_TABS } from "~/features/issues/issue-tabs";
import { getIssue, listIssues } from "~/features/issues/server/queries";
import {
  createProject,
  projectDsn,
} from "~/features/projects/server/create-project";
import { projectSummaries } from "~/features/projects/server/summaries";
import { getReport, listReports } from "~/features/reports/server/reports";
import { issue, project } from "~/platform/schema";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
  canWrite: boolean;
}

export interface ToolContext {
  db: Db;
  statusDb: StatusDbOrTx;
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

export function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

export const fail = (text: string): ToolOutput => ({ isError: true, text });

const issueUrl = (ctx: ToolContext, projectId: string, issueId: number) =>
  `${ctx.baseUrl}/p/${projectId}/issues/${issueId}`;

// A project of the workspace by id or name.
function projectByRef(ctx: ToolContext, ref: string) {
  const rows = ctx.db
    .select()
    .from(project)
    .where(eq(project.workspaceId, ctx.actor.workspaceId))
    .all();
  const wanted = ref.trim().toLowerCase();
  return (
    rows.find((row) => row.id === ref.trim()) ??
    rows.find((row) => row.name.toLowerCase() === wanted)
  );
}

const noProject = (ref: string) =>
  fail(`No project "${ref}". Call list_projects.`);

const projectRef = z.string().min(1).describe("Project name or id.");
const issueRef = z
  .number()
  .int()
  .positive()
  .describe("The issue number from list_issues.");

export const tools: McpTool[] = [
  defineTool({
    name: "list_projects",
    title: "List projects",
    description:
      "Lists the workspace's projects with their open, regressed and total issue counts.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const rows = projectSummaries(ctx.db, ctx.actor.workspaceId, new Date());
      return {
        text:
          rows.length === 0
            ? "No projects yet."
            : `${rows.length} project${rows.length === 1 ? "" : "s"}.`,
        data:
          rows.length === 0
            ? undefined
            : rows.map((row) => ({
                id: row.id,
                name: row.name,
                platform: row.platform,
                issues: row.counts,
                url: `${ctx.baseUrl}/p/${row.id}`,
              })),
      };
    },
  }),
  defineTool({
    name: "create_project",
    title: "Create project",
    description:
      "Creates a project and returns its DSN for the SDK. When the workspace already has a project with this name, it returns that project's DSN.",
    write: true,
    input: z.object({
      name: z
        .string()
        .trim()
        .min(1)
        .max(60)
        .describe("Project name, like the app's name."),
      platform: z
        .enum(PLATFORM_IDS)
        .describe("The app's framework. It picks the setup guide."),
    }),
    run: async (ctx, input) => {
      const existing = projectByRef(ctx, input.name);
      const row =
        existing ??
        createProject(ctx.db, { workspaceId: ctx.actor.workspaceId, ...input });
      const setupUrl = `${ctx.baseUrl}/p/${row.id}/setup`;
      const dsn = projectDsn(ctx.baseUrl, row);
      return {
        text: `${existing ? "Found" : "Created"} project ${input.name}. Setup guide: ${setupUrl}`,
        data: {
          id: row.id,
          dsn,
          scriptTag: `<script src="${ctx.baseUrl}/monitor.js" data-dsn="${dsn}"></script>`,
          setupUrl,
        },
      };
    },
  }),
  defineTool({
    name: "list_issues",
    title: "List issues",
    description:
      "Lists error issues. With a project: regressions first, then by last seen. Without one: every project of the workspace, newest first. inbox holds new and regressed issues.",
    write: false,
    input: z.object({
      project: projectRef
        .optional()
        .describe("Project name or id. Leave it out for all projects."),
      tab: z.enum(ISSUE_TABS).default("inbox"),
      query: z
        .string()
        .max(200)
        .optional()
        .describe("Words in the title, message or culprit."),
    }),
    run: async (ctx, input) => {
      const found =
        input.project === undefined
          ? undefined
          : projectByRef(ctx, input.project);
      if (input.project !== undefined && !found)
        return noProject(input.project);
      const rows = listIssues(
        ctx.db,
        found
          ? { projectId: found.id }
          : { workspaceId: ctx.actor.workspaceId },
        { tab: input.tab, query: input.query },
        new Date(),
      );
      const where = found ? found.name : "all projects";
      return {
        text:
          rows.length === 0
            ? `No ${input.tab} issues in ${where}.`
            : `${rows.length} issue${rows.length === 1 ? "" : "s"} in ${where}.`,
        data:
          rows.length === 0
            ? undefined
            : rows.map((row) => ({
                project: row.projectId,
                issue: row.id,
                title: row.title,
                message: row.subtitle,
                culprit: row.culprit,
                level: row.level,
                status: row.status,
                events: row.eventCount,
                users: row.userCount,
                firstSeen: row.firstSeen,
                lastSeen: row.lastSeen,
                url: issueUrl(ctx, row.projectId, row.id),
              })),
      };
    },
  }),
  defineTool({
    name: "list_reports",
    title: "List bug reports",
    description:
      "Lists the bug reports that people wrote in a project's app, newest first, with their breadcrumbs and the issue of the last error before the report.",
    write: false,
    input: z.object({
      project: projectRef,
      limit: z.number().int().min(1).max(100).default(20),
    }),
    run: async (ctx, input) => {
      const found = projectByRef(ctx, input.project);
      if (!found) return noProject(input.project);
      const rows = listReports(ctx.db, { projectId: found.id }, input.limit);
      const details = rows.map((row) => getReport(ctx.db, found.id, row.id));
      return {
        text:
          rows.length === 0
            ? `No bug reports in ${found.name}.`
            : `${rows.length} bug report${rows.length === 1 ? "" : "s"} in ${found.name}, newest first.`,
        data:
          rows.length === 0
            ? undefined
            : details.flatMap((row) =>
                row
                  ? [
                      {
                        report: row.id,
                        message: row.message,
                        email: row.email,
                        release: row.release,
                        environment: row.environment,
                        platform: row.platform,
                        tags: row.tags,
                        breadcrumbs: row.breadcrumbs.slice(-20),
                        createdAt: row.createdAt,
                        lastError: row.linkedIssue
                          ? {
                              issue: row.linkedIssue.issueId,
                              title: row.linkedIssue.title,
                              url: issueUrl(
                                ctx,
                                found.id,
                                row.linkedIssue.issueId,
                              ),
                            }
                          : null,
                        url: `${ctx.baseUrl}/p/${found.id}/reports/${row.id}`,
                      },
                    ]
                  : [],
              ),
      };
    },
  }),
  defineTool({
    name: "get_issue",
    title: "Get issue",
    description:
      "Returns everything needed to fix an error: the message, the stack trace with code, the request, tags and breadcrumbs of the latest event.",
    write: false,
    input: z.object({ project: projectRef, issue: issueRef }),
    run: async (ctx, input) => {
      const found = projectByRef(ctx, input.project);
      if (!found) return noProject(input.project);
      const detail = getIssue(
        ctx.db,
        found.id,
        input.issue,
        undefined,
        new Date(),
      );
      if (!detail) return fail(`No issue ${input.issue} in ${found.name}.`);
      return {
        text: `${buildAiPrompt(detail)}\n\nStatus: ${detail.issue.status}. ${detail.issue.eventCount} events. Open ${issueUrl(ctx, found.id, input.issue)}`,
      };
    },
  }),
  defineTool({
    name: "set_issue_status",
    title: "Resolve or ignore an issue",
    description:
      "Marks an issue resolved (fixed; it comes back as regressed when it happens again), ignored, or new.",
    write: true,
    input: z.object({
      project: projectRef,
      issue: issueRef,
      status: z.enum(["new", "resolved", "ignored"]),
    }),
    run: async (ctx, input) => {
      const found = projectByRef(ctx, input.project);
      if (!found) return noProject(input.project);
      const changed = ctx.db
        .update(issue)
        .set({
          status: input.status,
          resolvedAt: input.status === "resolved" ? new Date() : null,
        })
        .where(and(eq(issue.id, input.issue), eq(issue.projectId, found.id)))
        .run();
      if (changed.changes === 0) {
        return fail(`No issue ${input.issue} in ${found.name}.`);
      }
      return {
        text: `Issue ${input.issue} is ${input.status}. Open ${issueUrl(ctx, found.id, input.issue)}`,
      };
    },
  }),
];
