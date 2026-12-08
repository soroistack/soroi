import type { DbOrTx } from "~/platform/db";
import { listAccounts } from "~/features/accounts/server/service";
import { budgetOf } from "~/features/budget/server/service";
import { listChanges } from "~/features/changes/server/service";
import { addDays, daysInMonth, todayIn } from "~/features/clock/days";
import { platformApi } from "~/features/platforms/server/platform-api";

const DEFAULT_ZONE = "Europe/Tallinn";

// One month of campaigns, this month when none is given: the days each one spent, its start and end, the changes made to
// it, and the page posts published that month.
export async function calendarMonth(
  db: DbOrTx,
  workspaceId: string,
  wanted: string | undefined,
) {
  const [accounts, budget, changes] = await Promise.all([
    listAccounts(db, workspaceId),
    budgetOf(db, workspaceId),
    listChanges(db, workspaceId, { status: ["applied"], limit: 1000 }),
  ]);
  const zone = accounts[0]?.timeZone ?? DEFAULT_ZONE;
  const today = todayIn(zone);
  const month = wanted ?? today.slice(0, 7);
  const from = `${month}-01`;
  const days = Array.from({ length: daysInMonth(from) }, (_, i) =>
    addDays(from, i),
  );
  const to = days.at(-1) ?? from;
  const perAccount = await Promise.all(
    accounts.map(async (account) => {
      const api = platformApi(db, account);
      const [campaigns, stats, pages, posts] = await Promise.all([
        api.campaigns(account),
        from <= today
          ? api.days(account, from, to < today ? to : today)
          : Promise.resolve([]),
        api.pages(account),
        api.pagePosts(account),
      ]);
      const rows = campaigns
        .map((campaign) => {
          const own = stats.filter((row) => row.campaignId === campaign.id);
          const spend = Object.fromEntries(
            own
              .filter((row) => row.spend > 0)
              .map((row) => [row.day, row.spend]),
          );
          return {
            id: campaign.id,
            accountId: account.id,
            platform: account.platform,
            name: campaign.name,
            status: campaign.status,
            startDay: campaign.startDay,
            endDay: campaign.endDay,
            boost: campaign.postId !== null,
            spend,
            changes: changes
              .filter(
                (row) =>
                  row.accountId === account.id &&
                  row.campaignId === campaign.id,
              )
              .map((row) => ({
                id: row.id,
                day: todayIn(account.timeZone, row.decidedAt ?? row.createdAt),
                before: row.before,
                after: row.after,
              }))
              .filter((row) => row.day >= from && row.day <= to),
          };
        })
        .filter(
          (row) =>
            Object.keys(row.spend).length > 0 ||
            row.changes.length > 0 ||
            (row.startDay >= from && row.startDay <= to) ||
            (row.endDay !== null && row.endDay >= from && row.endDay <= to) ||
            (row.status === "active" &&
              row.startDay <= to &&
              (row.endDay ?? to) >= from &&
              from <= today),
        );
      const pageOf = new Map(pages.map((page) => [page.id, page]));
      const published = posts
        .filter((post) => post.publishedDay >= from && post.publishedDay <= to)
        .map((post) => ({
          id: post.id,
          day: post.publishedDay,
          text: post.text,
          network: pageOf.get(post.pageId)?.network ?? "facebook",
        }));
      return { rows, published };
    }),
  );
  return {
    month,
    today,
    days,
    currency: budget.currency,
    campaigns: perAccount
      .flatMap((row) => row.rows)
      .sort(
        (a, b) =>
          a.platform.localeCompare(b.platform) ||
          a.startDay.localeCompare(b.startDay) ||
          a.name.localeCompare(b.name),
      ),
    posts: perAccount.flatMap((row) => row.published),
  };
}
