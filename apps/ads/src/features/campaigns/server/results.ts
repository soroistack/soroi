import type { AdAccount } from "~/features/accounts/server/schema";
import type { Range } from "~/features/clock/range";
import type { Platform } from "~/features/platforms/platform";
import type { RemoteDay } from "~/features/platforms/server/platform-api";
import type { DbOrTx } from "~/platform/db";
import {
  listAccounts,
  workspaceToday,
} from "~/features/accounts/server/service";
import { budgetOf } from "~/features/budget/server/service";
import { addDays, daysBetween, todayIn } from "~/features/clock/days";
import { accountRange, previousDays, rangeDays } from "~/features/clock/range";
import { platformApi } from "~/features/platforms/server/platform-api";

type Sum = { spend: number; clicks: number; results: number };

// Every campaign day of every account from `from` to `to`, with the account's platform.
export async function accountDays(
  db: DbOrTx,
  accounts: AdAccount[],
  from: string,
  to: string,
): Promise<(RemoteDay & { platform: Platform })[]> {
  const rows = await Promise.all(
    accounts.map(async (account) =>
      (await platformApi(db, account).days(account, from, to)).map((row) => ({
        ...row,
        platform: account.platform,
      })),
    ),
  );
  return rows.flat();
}

function sum(rows: Sum[]): Sum {
  return rows.reduce(
    (total, row) => ({
      spend: total.spend + row.spend,
      clicks: total.clicks + row.clicks,
      results: total.results + row.results,
    }),
    { spend: 0, clicks: 0, results: 0 },
  );
}

// Spend, clicks and results for the range, per day for the small charts, and the same numbers
// for the period before it. Each account counts days in its own zone, like the campaign table.
export async function resultsOverview(
  db: DbOrTx,
  workspaceId: string,
  range: Range,
) {
  const [accounts, budget] = await Promise.all([
    listAccounts(db, workspaceId),
    budgetOf(db, workspaceId),
  ]);
  const today = workspaceToday(accounts);
  const { from, to } = rangeDays(range, today);
  const perAccount = await Promise.all(
    accounts.map(async (account) => {
      const ownToday = todayIn(account.timeZone);
      const own = accountRange(range, ownToday, today);
      const before = previousDays(range, range === "month" ? today : ownToday);
      const rows = await platformApi(db, account).days(
        account,
        before?.from ?? own.from,
        own.to,
      );
      return {
        inRange: rows
          .filter((row) => row.day >= own.from && row.day <= own.to)
          .map((row) => ({ ...row, index: daysBetween(own.from, row.day) })),
        before: rows.filter(
          (row) => before && row.day >= before.from && row.day <= before.to,
        ),
      };
    }),
  );
  const inRange = perAccount.flatMap((row) => row.inRange);
  const days = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => ({
    day: addDays(from, i),
    ...sum(inRange.filter((row) => row.index === i)),
  }));
  return {
    currency: budget.currency,
    resultName: budget.resultName,
    today,
    days,
    current: sum(inRange),
    previous:
      range === "today" ? null : sum(perAccount.flatMap((row) => row.before)),
  };
}
