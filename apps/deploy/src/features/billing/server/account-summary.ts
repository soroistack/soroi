import type { BillingSummary } from "@soroi/suite/billing";
import type { AccountRequestDeps } from "~/features/billing/server/account-request";
import {
  answerAccount,
  readManagerRequest,
} from "~/features/billing/server/account-request";
import { getBillingOverview } from "~/features/billing/server/service";

export async function handleBillingSummary(
  request: Request,
  deps: AccountRequestDeps,
) {
  const asked = await readManagerRequest(request, "summary", deps);
  if (!asked.ok) return asked.response;
  const overview = await getBillingOverview(
    deps.db,
    asked.workspaceId,
    deps.now,
  );
  const summary: BillingSummary = {
    card: overview.card,
    company: {
      name: overview.businessDetails.companyName,
      vatId: overview.businessDetails.vatId,
      vatIdStatus: overview.businessDetails.vatIdStatus,
    },
    pastDueSince: overview.pastDueSince?.toISOString() ?? null,
    monthToDateCents: overview.monthToDateCents,
    projectedMonthCents: overview.projectedMonthCents,
    invoices: overview.invoices.flatMap(({ status, ...invoice }) =>
      status === "empty" || status === "void"
        ? []
        : [
            {
              id: invoice.id,
              month: invoice.month,
              description: invoice.description,
              date: invoice.date.toISOString(),
              status,
              netCents: invoice.totalCents,
              taxCents: invoice.taxCents,
              hasDocument: invoice.hasDocument,
            },
          ],
    ),
  };
  return answerAccount(200, summary);
}
