import type { AdAccount } from "~/features/accounts/server/schema";
import type { Range } from "~/features/clock/range";
import type { Platform } from "~/features/platforms/platform";
import type { RemoteCampaign } from "~/features/platforms/server/platform-api";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { findAccount, listAccounts } from "~/features/accounts/server/service";
import { budgetOf } from "~/features/budget/server/service";
import { listChanges } from "~/features/changes/server/service";
import { addDays, todayIn } from "~/features/clock/days";
import { rangeDays } from "~/features/clock/range";
import { platformApi } from "~/features/platforms/server/platform-api";

export type Totals = {
  spend: number;
  impressions: number;
  clicks: number;
  results: number;
};

export type CampaignRow = RemoteCampaign &
  Totals & {
    accountId: string;
    accountName: string;
    platform: Platform;
  };

const zero = (): Totals => ({
  spend: 0,
  impressions: 0,
  clicks: 0,
  results: 0,
});

function addTo(sum: Totals, row: Totals) {
  sum.spend += row.spend;
  sum.impressions += row.impressions;
  sum.clicks += row.clicks;
  sum.results += row.results;
}

async function accountRows(
  db: DbOrTx,
  account: AdAccount,
  days: (today: string) => { from: string; to: string },
): Promise<CampaignRow[]> {
  const api = platformApi(db, account);
  const { from, to } = days(todayIn(account.timeZone));
  const [campaigns, stats] = await Promise.all([
    api.campaigns(account),
    api.days(account, from, to),
  ]);
  const byCampaign = new Map<string, Totals>();
  for (const day of stats) {
    const sum = byCampaign.get(day.campaignId) ?? zero();
    addTo(sum, day);
    byCampaign.set(day.campaignId, sum);
  }
  return campaigns.map((campaign) => ({
    ...campaign,
    ...(byCampaign.get(campaign.id) ?? zero()),
    accountId: account.id,
    accountName: account.name,
    platform: account.platform,
  }));
}

// Every campaign of every connected account with its numbers for the days. Each account counts
// days in its own zone.
export async function workspaceCampaigns(
  db: DbOrTx,
  workspaceId: string,
  days: (today: string) => { from: string; to: string },
) {
  const accounts = await listAccounts(db, workspaceId);
  const rows = (
    await Promise.all(accounts.map((account) => accountRows(db, account, days)))
  ).flat();
  return { accounts, rows };
}

const statusOrder = { active: 0, paused: 1 };

export async function campaignTable(
  db: DbOrTx,
  workspaceId: string,
  range: Range,
) {
  const [{ accounts, rows }, budget] = await Promise.all([
    workspaceCampaigns(db, workspaceId, (today) => rangeDays(range, today)),
    budgetOf(db, workspaceId),
  ]);
  rows.sort(
    (a, b) =>
      statusOrder[a.status] - statusOrder[b.status] || b.spend - a.spend,
  );
  const totals = zero();
  for (const row of rows) addTo(totals, row);
  return {
    currency: budget.currency,
    accounts: accounts.map((account) => ({
      id: account.id,
      platform: account.platform,
    })),
    rows,
    totals,
  };
}

const CHART_DAYS = 30;

export async function campaignDetail(
  db: DbOrTx,
  workspaceId: string,
  accountId: string,
  campaignId: string,
) {
  const account = await findAccount(db, workspaceId, accountId);
  const api = platformApi(db, account);
  const today = todayIn(account.timeZone);
  const from = addDays(today, -(CHART_DAYS - 1));
  const [campaigns, stats, ads, changes, budget] = await Promise.all([
    api.campaigns(account),
    api.days(account, from, today),
    api.ads(account, campaignId).catch(() => null),
    listChanges(db, workspaceId, { accountId, campaignId, limit: 30 }),
    budgetOf(db, workspaceId),
  ]);
  const campaign = campaigns.find((row) => row.id === campaignId);
  if (!campaign || !ads) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such campaign in this workspace.",
    });
  }
  const own = stats.filter((row) => row.campaignId === campaignId);
  const byDay = new Map(own.map((row) => [row.day, row]));
  const days = Array.from({ length: CHART_DAYS }, (_, i) => {
    const day = addDays(from, i);
    const row = byDay.get(day);
    return {
      day,
      spend: row?.spend ?? 0,
      results: row?.results ?? 0,
      clicks: row?.clicks ?? 0,
    };
  });
  const totals = zero();
  for (const row of own) addTo(totals, row);
  return {
    currency: budget.currency,
    account: {
      id: account.id,
      name: account.name,
      platform: account.platform,
      externalId: account.externalId,
      demo: account.demo,
    },
    campaign,
    today,
    totals,
    days,
    ads,
    changes,
  };
}
