import type { Currency } from "~/features/money/money";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { adAccount } from "~/features/accounts/server/schema";
import { monthPace, remainingDays } from "~/features/budget/forecast";
import { monthBudget } from "~/features/budget/server/schema";
import { workspaceCampaigns } from "~/features/campaigns/server/service";
import { dayFraction, monthStart, todayIn } from "~/features/clock/days";
import { PLATFORMS } from "~/features/platforms/platform";

const DEFAULT_ZONE = "Europe/Tallinn";

export async function budgetOf(db: DbOrTx, workspaceId: string) {
  const [row] = await db
    .select()
    .from(monthBudget)
    .where(eq(monthBudget.workspaceId, workspaceId));
  return row ?? { workspaceId, currency: "EUR", google: 0, meta: 0 };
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

// This month per platform and in total: budget, spent, and the forecast if nothing changes.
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
  return {
    currency: budget.currency,
    today,
    daysLeft: remainingDays(today, fraction),
    platforms,
    total: monthPace({
      budget: connected.reduce((sum, row) => sum + row.budget, 0),
      spent: connected.reduce((sum, row) => sum + row.spent, 0),
      activeDaily: connected.reduce((sum, row) => sum + row.activeDaily, 0),
      today,
      fraction,
    }),
  };
}
