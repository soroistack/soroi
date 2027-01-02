import type { ChangeInput } from "~/features/changes/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { findAccount, listAccounts } from "~/features/accounts/server/service";
import { budgetOf } from "~/features/budget/server/service";
import { listChanges } from "~/features/changes/server/service";
import { todayIn } from "~/features/clock/days";
import { platformApi } from "~/features/platforms/server/platform-api";

// The Facebook pages and Instagram profiles of every Meta account, with their posts and each
// post's boosts. Waiting boost proposals are marked, so nobody boosts a post twice.
export async function listPages(db: DbOrTx, workspaceId: string) {
  const [accounts, budget, waiting] = await Promise.all([
    listAccounts(db, workspaceId),
    budgetOf(db, workspaceId),
    listChanges(db, workspaceId, { status: ["proposed"] }),
  ]);
  const waitingPosts = new Set(
    waiting.filter((row) => row.kind === "boost").map((row) => row.campaignId),
  );
  const pages = await Promise.all(
    accounts
      .filter((account) => account.platform === "meta")
      .map(async (account) => {
        const api = platformApi(db, account);
        const today = todayIn(account.timeZone);
        const [pages, posts, campaigns] = await Promise.all([
          api.pages(account),
          api.pagePosts(account),
          api.campaigns(account),
        ]);
        const boosts = campaigns.filter((row) => row.postId !== null);
        const from = boosts.reduce(
          (min, row) => (row.startDay < min ? row.startDay : min),
          today,
        );
        const days =
          boosts.length > 0 ? await api.days(account, from, today) : [];
        const boostOf = (postId: string) =>
          boosts
            .filter((row) => row.postId === postId)
            .map((row) => {
              const own = days.filter((day) => day.campaignId === row.id);
              return {
                campaignId: row.id,
                accountId: account.id,
                status: row.status,
                dailyBudget: row.dailyBudget,
                startDay: row.startDay,
                endDay: row.endDay,
                spend: own.reduce((sum, day) => sum + day.spend, 0),
                clicks: own.reduce((sum, day) => sum + day.clicks, 0),
                results: own.reduce((sum, day) => sum + day.results, 0),
              };
            });
        return pages.map((page) => ({
          ...page,
          accountId: account.id,
          today,
          posts: posts
            .filter((post) => post.pageId === page.id)
            .map((post) => ({
              ...post,
              boosts: boostOf(post.id),
              waiting: waitingPosts.has(post.id),
            })),
        }));
      }),
  );
  return {
    currency: budget.currency,
    resultName: budget.resultName,
    pages: pages.flat(),
  };
}

// A boost of a page post as a change, with the post's text for the history.
export async function boostChange(
  db: DbOrTx,
  workspaceId: string,
  input: {
    accountId: string;
    postId: string;
    dailyBudget: number;
    days: number;
    reason?: string;
  },
): Promise<ChangeInput> {
  const account = await findAccount(db, workspaceId, input.accountId);
  const posts = await platformApi(db, account).pagePosts(account);
  const post = posts.find((row) => row.id === input.postId);
  if (!post) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such page post in this account.",
    });
  }
  return {
    accountId: account.id,
    campaignId: post.id,
    reason: input.reason,
    after: {
      kind: "boost",
      postId: post.id,
      text: post.text,
      dailyBudget: input.dailyBudget,
      days: input.days,
    },
  };
}
