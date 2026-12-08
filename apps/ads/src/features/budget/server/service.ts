import type { Currency } from "~/features/money/money";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { adAccount } from "~/features/accounts/server/schema";
import { monthPace, remainingDays } from "~/features/budget/forecast";
import { monthBudget } from "~/features/budget/server/schema";
import { accountDays } from "~/features/campaigns/server/results";
import { workspaceCampaigns } from "~/features/campaigns/server/service";
import {
  addDays,
  dayFraction,
  daysInMonth,
  monthStart,
  todayIn,
} from "~/features/clock/days";
import { PLATFORMS } from "~/features/platforms/platform";

const DEFAULT_ZONE = "Europe/Tallinn";

export async function budgetOf(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(monthBudget)
    .where(eq(monthBudget.workspaceId, workspaceId));
  return (
    row ?? {
      workspaceId,
      currency: "EUR",
      google: 0,
      meta: 0,
      resultName: "result",
    }
  );
}

export async function saveBudget(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: { currency: Currency; google: number; meta: number },
) {
  const accounts = await db
    .select({ currency: adAccount.currency })
    .from(adAccount)
    .where(eq(adAccount.workspaceId, workspaceId));
  if (accounts.some((row) => row.currency !== input.currency)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `The ad accounts bill in ${accounts[0]?.currency}. The budget uses the same currency.`,
    });
  }
  await db
    .insert(monthBudget)
    .values({ workspaceId, ...input, updatedBy: userId })
    .onConflictDoUpdate({
      target: monthBudget.workspaceId,
      set: { ...input, updatedBy: userId, updatedAt: new Date() },
    });
}

export async function saveResultName(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  resultName: string,
) {
  await db
    .insert(monthBudget)
    .values({ workspaceId, resultName, updatedBy: userId })
    .onConflictDoUpdate({
      target: monthBudget.workspaceId,
      set: { resultName, updatedBy: userId, updatedAt: new Date() },
    });
}

// This month per platform and in total: budget, spent, the forecast if nothing changes, and
// the spend of each day so far.
export async function monthOverview(db: DbOrTx, workspaceId: string) {
  const [{ accounts, rows }, budget] = await Promise.all([
    workspaceCampaigns(db, workspaceId, (today) => ({
      from: monthStart(today),
      to: today,
    })),
    budgetOf(db, workspaceId),
  ]);
  const zone = accounts[0]?.timeZone ?? DEFAULT_ZONE;
  const today = todayIn(zone);
  const fraction = dayFraction(zone);
  const platforms = PLATFORMS.map((platform) => {
    const own = rows.filter((row) => row.platform === platform);
    return {
      platform,
      connected: accounts.some((account) => account.platform === platform),
      ...monthPace({
        budget: budget[platform],
        spent: own.reduce((sum, row) => sum + row.spend, 0),
        activeDaily: own
          .filter((row) => row.status === "active")
          .reduce((sum, row) => sum + row.dailyBudget, 0),
        today,
        fraction,
      }),
    };
  });
  const connected = platforms.filter((row) => row.connected);
  const start = monthStart(today);
  const spent = await accountDays(db, accounts, start, today);
  const days = Array.from({ length: daysInMonth(today) }, (_, i) => {
    const day = addDays(start, i);
    const own = spent.filter((row) => row.day === day);
    const of = (platform: string) =>
      own
        .filter((row) => row.platform === platform)
        .reduce((sum, row) => sum + row.spend, 0);
    return { day, google: of("google"), meta: of("meta") };
  });
  return {
    currency: budget.currency,
    today,
    daysLeft: remainingDays(today, fraction),
    platforms,
    days,
    total: monthPace({
      budget: connected.reduce((sum, row) => sum + row.budget, 0),
      spent: connected.reduce((sum, row) => sum + row.spent, 0),
      activeDaily: connected.reduce((sum, row) => sum + row.activeDaily, 0),
      today,
      fraction,
    }),
  };
}
