import type { AdAccount } from "~/features/accounts/server/schema";
import type { Range } from "~/features/clock/range";
import type { Platform } from "~/features/platforms/platform";
import type { RemoteDay } from "~/features/platforms/server/platform-api";
import type { DbOrTx } from "~/platform/db";
import { listAccounts } from "~/features/accounts/server/service";
import { budgetOf } from "~/features/budget/server/service";
import { addDays, todayIn } from "~/features/clock/days";
import { previousDays, rangeDays } from "~/features/clock/range";
import { platformApi } from "~/features/platforms/server/platform-api";

type Sum = { spend: number; clicks: number; results: number };

const DEFAULT_ZONE = "Europe/Tallinn";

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
// for the period before it.
export async function resultsOverview(
  db: DbOrTx,
  workspaceId: string,
  range: Range,
) {
  const [accounts, budget] = await Promise.all([
    listAccounts(db, workspaceId),
    budgetOf(db, workspaceId),
  ]);
  const today = todayIn(accounts[0]?.timeZone ?? DEFAULT_ZONE);
  const { from, to } = rangeDays(range, today);
  const previous = previousDays(range, today);
  const rows = await accountDays(db, accounts, previous?.from ?? from, to);
  const inRange = rows.filter((row) => row.day >= from && row.day <= to);
  const length =
    Math.round(
      (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
        86_400_000,
    ) + 1;
  const days = Array.from({ length }, (_, i) => {
    const day = addDays(from, i);
    return { day, ...sum(inRange.filter((row) => row.day === day)) };
  });
  return {
    currency: budget.currency,
    resultName: budget.resultName,
    today,
    days,
    current: sum(inRange),
    previous: previous
      ? sum(
          rows.filter(
            (row) => row.day >= previous.from && row.day <= previous.to,
          ),
        )
      : null,
  };
}
