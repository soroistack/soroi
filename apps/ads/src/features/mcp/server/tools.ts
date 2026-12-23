import type { CampaignRow } from "~/features/campaigns/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { findAccount } from "~/features/accounts/server/service";
import { monthOverview } from "~/features/budget/server/service";
import {
  campaignDetail,
  campaignTable,
  workspaceCampaigns,
} from "~/features/campaigns/server/service";
import { listChanges, propose } from "~/features/changes/server/service";
import { RANGES } from "~/features/clock/range";
import { boostChange, listPages } from "~/features/pages/server/service";
import { CAMPAIGN_STATUSES } from "~/features/platforms/platform";
import { adFromPost } from "~/features/posts-link/server/ad-draft";
import { listPosts } from "~/features/posts-link/server/service";

// The person and agent behind one MCP call, from Account's relay token.
export interface McpActor {
  userId: string;
  workspaceId: string;
  canWrite: boolean;
  agentName: string;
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

const campaignUrl = (
  ctx: ToolContext,
  row: { accountId: string; id: string },
) => `${ctx.baseUrl}/c/${row.accountId}/${row.id}`;

const listed = (ctx: ToolContext, row: CampaignRow) => ({
  id: row.id,
  accountId: row.accountId,
  name: row.name,
  platform: row.platform,
  kind: row.kind,
  status: row.status,
  dailyBudget: row.dailyBudget,
  spend: row.spend,
  impressions: row.impressions,
  clicks: row.clicks,
  results: row.results,
  costPerResult: row.results > 0 ? Math.round(row.spend / row.results) : null,
  url: campaignUrl(ctx, row),
});

const campaignRef = z
  .string()
  .min(1)
  .describe("The campaign id from list_campaigns, or its exact name.");

const reason = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .describe(
    "Why, in one or two sentences with the numbers behind it. The person reads it before approving.",
  );

// A campaign by id, or by name when only one campaign that has not ended has the name.
async function campaignByRef(ctx: ToolContext, ref: string) {
  const { rows } = await workspaceCampaigns(
    ctx.db,
    ctx.actor.workspaceId,
    "today",
  );
  const wanted = ref.trim().toLowerCase();
  const byId = rows.find((row) => row.id === ref.trim());
  if (byId) return byId;
  const byName = rows.filter(
    (row) => !row.ended && row.name.trim().toLowerCase() === wanted,
  );
  return byName.length === 1 ? byName[0] : undefined;
}

const notFound = (ref: string) =>
  fail(
    `No campaign "${ref}", or two campaigns have that name. Call list_campaigns and use the id.`,
  );

async function proposed(
  ctx: ToolContext,
  row: CampaignRow,
  after: Parameters<typeof propose>[2]["after"],
  why: string,
): Promise<ToolOutput> {
  if (row.ended) return fail(`"${row.name}" has ended.`);
  const created = await propose(
    ctx.db,
    { ...ctx.actor, agentName: ctx.actor.agentName },
    { accountId: row.accountId, campaignId: row.id, after, reason: why },
  );
  return {
    text: `Proposed. Nothing changes until someone approves it at ${ctx.baseUrl}/changes`,
    data: { changeId: created.id, status: created.status },
  };
}

export const tools: McpTool[] = [
  defineTool({
    name: "get_month",
    title: "Get the month",
    description:
      "This month per platform and in total: budget, spent, the daily budgets of running campaigns, and the forecast (spent plus every active daily budget until the campaign or the month ends). Amounts in cents.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const month = await monthOverview(ctx.db, ctx.actor.workspaceId);
      return {
        text: `${month.currency}, ${Math.ceil(month.daysLeft)} days left in the month.`,
        data: month,
      };
    },
  }),
  defineTool({
    name: "list_campaigns",
    title: "List campaigns",
    description:
      "Lists every Google Ads and Meta campaign of the workspace with its status, daily budget, spend, impressions, clicks, results and cost per result for the days. Amounts in cents.",
    write: false,
    input: z.object({
      days: z
        .enum(RANGES)
        .default("30d")
        .describe("today, 7d, 30d (ending today) or month (this month)."),
    }),
    run: async (ctx, input) => {
      const table = await campaignTable(
        ctx.db,
        ctx.actor.workspaceId,
        input.days,
      );
      if (table.accounts.length === 0) {
        return {
          text: "No ad accounts are connected. The person connects them in Settings.",
        };
      }
      return {
        text: `${table.rows.length} campaigns, ${table.currency}.`,
        data: {
          currency: table.currency,
          totals: table.totals,
          campaigns: table.rows.map((row) => listed(ctx, row)),
        },
      };
    },
  }),
  defineTool({
    name: "get_campaign",
    title: "Get campaign",
    description:
      "Returns one campaign with its last 30 days day by day, its ads and its recent changes. Amounts in cents.",
    write: false,
    input: z.object({ campaign: campaignRef }),
    run: async (ctx, input) => {
      const row = await campaignByRef(ctx, input.campaign);
      if (!row) return notFound(input.campaign);
      const detail = await campaignDetail(
        ctx.db,
        ctx.actor.workspaceId,
        row.accountId,
        row.id,
      );
      return {
        text: `${detail.campaign.name}: ${campaignUrl(ctx, row)}`,
        data: {
          currency: detail.currency,
          campaign: detail.campaign,
          platform: detail.account.platform,
          last30Days: detail.totals,
          days: detail.days,
          ads: detail.ads.map((ad) => ({
            headline: ad.headline,
            body: ad.body,
            cta: ad.cta,
            link: ad.link,
            postTitle: ad.postTitle,
          })),
          changes: detail.changes.map((change) => ({
            status: change.status,
            before: change.before,
            after: change.after,
            reason: change.reason,
            by: change.agentName ?? change.createdByName,
            at: change.createdAt,
          })),
        },
      };
    },
  }),
  defineTool({
    name: "list_changes",
    title: "List changes",
    description:
      "Lists the workspace's campaign changes, newest first: waiting proposals, and applied, rejected or failed changes.",
    write: false,
    input: z.object({
      waitingOnly: z.boolean().default(false),
    }),
    run: async (ctx, input) => {
      const rows = await listChanges(ctx.db, ctx.actor.workspaceId, {
        status: input.waitingOnly ? ["proposed"] : undefined,
        limit: 50,
      });
      return {
        text: rows.length === 0 ? "No changes." : `${rows.length} changes.`,
        data: rows.map((row) => ({
          id: row.id,
          campaign: row.campaignName,
          status: row.status,
          before: row.before,
          after: row.after,
          reason: row.reason,
          by: row.agentName
            ? `${row.agentName} for ${row.createdByName}`
            : row.createdByName,
          at: row.createdAt,
        })),
      };
    },
  }),
  defineTool({
    name: "list_posts",
    title: "List posts",
    description:
      "Lists the workspace's Soroi Posts posts with their copies, for propose_ad.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const posts = await listPosts(ctx.db, ctx.actor.workspaceId);
      return {
        text:
          posts.length === 0
            ? "No posts in Soroi Posts yet."
            : `${posts.length} posts.`,
        data: posts.length === 0 ? undefined : posts,
      };
    },
  }),
  defineTool({
    name: "propose_budget",
    title: "Propose a daily budget",
    description:
      "Proposes a new daily budget for a campaign. It waits for a person's approval in the app.",
    write: true,
    input: z.object({
      campaign: campaignRef,
      dailyBudget: z
        .number()
        .int()
        .min(100)
        .max(10_000_000)
        .describe("The new daily budget in cents."),
      reason,
    }),
    run: async (ctx, input) => {
      const row = await campaignByRef(ctx, input.campaign);
      if (!row) return notFound(input.campaign);
      return proposed(
        ctx,
        row,
        { kind: "budget", dailyBudget: input.dailyBudget },
        input.reason,
      );
    },
  }),
  defineTool({
    name: "propose_status",
    title: "Propose pause or resume",
    description:
      "Proposes to pause or resume a campaign. It waits for a person's approval in the app.",
    write: true,
    input: z.object({
      campaign: campaignRef,
      status: z
        .enum(CAMPAIGN_STATUSES)
        .describe("active resumes, paused pauses."),
      reason,
    }),
    run: async (ctx, input) => {
      const row = await campaignByRef(ctx, input.campaign);
      if (!row) return notFound(input.campaign);
      return proposed(
        ctx,
        row,
        { kind: "status", status: input.status },
        input.reason,
      );
    },
  }),
  defineTool({
    name: "propose_ad",
    title: "Propose an ad from a post",
    description:
      "Proposes a new ad in a campaign from a Soroi Posts post and one of its copies (list_posts). It waits for a person's approval in the app.",
    write: true,
    input: z.object({
      campaign: campaignRef,
      postId: z.uuid(),
      copyId: z
        .uuid()
        .optional()
        .describe("Leave it out for the post's picked copy."),
      reason,
    }),
    run: async (ctx, input) => {
      const row = await campaignByRef(ctx, input.campaign);
      if (!row) return notFound(input.campaign);
      const account = await findAccount(
        ctx.db,
        ctx.actor.workspaceId,
        row.accountId,
      );
      const after = await adFromPost(ctx.db, account, {
        campaignId: row.id,
        postId: input.postId,
        copyId: input.copyId,
      });
      return proposed(ctx, row, after, input.reason);
    },
  }),
  defineTool({
    name: "list_page_posts",
    title: "List page posts",
    description:
      "Lists the Facebook and Instagram posts of the Meta accounts, with each post's boosts and their results. For propose_boost.",
    write: false,
    input: z.object({}),
    run: async (ctx) => {
      const { pages } = await listPages(ctx.db, ctx.actor.workspaceId);
      return {
        text:
          pages.length === 0
            ? "No Facebook or Instagram pages. Connect a Meta account first."
            : `${pages.length} pages.`,
        data: pages.length === 0 ? undefined : pages,
      };
    },
  }),
  defineTool({
    name: "propose_boost",
    title: "Propose a post boost",
    description:
      "Proposes to boost a Facebook or Instagram post (list_page_posts) with a daily budget for some days. It waits for a person's approval in the app.",
    write: true,
    input: z.object({
      accountId: z.uuid().describe("The Meta account id of the post's page."),
      postId: z.uuid(),
      dailyBudget: z
        .number()
        .int()
        .min(100)
        .max(10_000_000)
        .describe("The daily budget in cents."),
      days: z.number().int().min(1).max(90),
      reason,
    }),
    run: async (ctx, input) => {
      const change = await boostChange(ctx.db, ctx.actor.workspaceId, input);
      const created = await propose(
        ctx.db,
        { ...ctx.actor, agentName: ctx.actor.agentName },
        change,
      );
      return {
        text: `Proposed. Nothing changes until someone approves it at ${ctx.baseUrl}/changes`,
        data: { changeId: created.id, status: created.status },
      };
    },
  }),
];
