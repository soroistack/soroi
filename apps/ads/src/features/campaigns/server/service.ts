import type { AdAccount } from "~/features/accounts/server/schema";
import type { Range } from "~/features/clock/range";
import type { Platform } from "~/features/platforms/platform";
import type { RemoteCampaign } from "~/features/platforms/server/platform-api";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  findAccount,
  listAccounts,
  workspaceToday,
} from "~/features/accounts/server/service";
import { budgetOf } from "~/features/budget/server/service";
import { listChanges } from "~/features/changes/server/service";
import { addDays, todayIn } from "~/features/clock/days";
import { accountRange } from "~/features/clock/range";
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
    ended: boolean;
  };

const hasEnded = (campaign: RemoteCampaign, today: string) =>
  campaign.removed || (campaign.endDay !== null && campaign.endDay < today);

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
  range: Range,
  shared: string,
): Promise<CampaignRow[]> {
  const api = platformApi(db, account);
  const today = todayIn(account.timeZone);
  const { from, to } = accountRange(range, today, shared);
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
    ended: hasEnded(campaign, today),
  }));
}

// Every campaign of every connected account with its numbers for the range. Each account counts
// days in its own zone.
export async function workspaceCampaigns(
  db: DbOrTx,
  workspaceId: string,
  range: Range,
) {
  const accounts = await listAccounts(db, workspaceId);
  const shared = workspaceToday(accounts);
  const rows = (
    await Promise.all(
      accounts.map((account) => accountRows(db, account, range, shared)),
    )
  ).flat();
  return { accounts, rows };
}

const order = (row: CampaignRow) =>
  row.ended ? 2 : row.status === "active" ? 0 : 1;

export async function campaignTable(
  db: DbOrTx,
  workspaceId: string,
  range: Range,
) {
  const [{ accounts, rows }, budget] = await Promise.all([
    workspaceCampaigns(db, workspaceId, range),
    budgetOf(db, workspaceId),
  ]);
  // A boost that ended before the range is only clutter.
  const shown = rows
    .filter((row) => !row.ended || row.spend > 0)
    .sort((a, b) => order(a) - order(b) || b.spend - a.spend);
  const totals = zero();
  for (const row of shown) addTo(totals, row);
  return {
    currency: budget.currency,
    resultName: budget.resultName,
    accounts: accounts.map((account) => ({
      id: account.id,
      platform: account.platform,
    })),
    rows: shown,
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
  const [campaigns, stats, changes, budget] = await Promise.all([
    api.campaigns(account),
    api.days(account, from, today),
    listChanges(db, workspaceId, { accountId, campaignId, limit: 30 }),
    budgetOf(db, workspaceId),
  ]);
  const campaign = campaigns.find((row) => row.id === campaignId);
  if (!campaign) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "No such campaign in this workspace.",
    });
  }
  const ads = await api.ads(account, campaignId);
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
    resultName: budget.resultName,
    account: {
      id: account.id,
      name: account.name,
      platform: account.platform,
      externalId: account.externalId,
      demo: account.demo,
    },
    campaign: {
      ...campaign,
      ended: hasEnded(campaign, today),
    },
    today,
    totals,
    days,
    ads,
    changes,
  };
}
