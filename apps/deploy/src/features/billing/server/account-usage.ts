import type { BillingUsage } from "@soroi/suite/billing";
import type { AccountRequestDeps } from "~/features/billing/server/account-request";
import {
  answerAccount,
  readManagerRequest,
} from "~/features/billing/server/account-request";
import { monthToDate, projectedMonth } from "~/features/billing/server/ledger";

export async function handleBillingUsage(
  request: Request,
  deps: AccountRequestDeps,
) {
  const asked = await readManagerRequest(request, "usage", deps);
  if (!asked.ok) return asked.response;
  const [soFar, projected] = await Promise.all([
    monthToDate(deps.db, asked.workspaceId, deps.now),
    projectedMonth(deps.db, asked.workspaceId, deps.now),
  ]);
  const usage: BillingUsage = {
    monthToDateCents: soFar.totalCents,
    projectedMonthCents: projected.totalCents,
  };
  return answerAccount(200, usage);
}
