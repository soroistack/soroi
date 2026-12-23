import type { BillingSummary } from "@soroi/suite/billing";
import type { DbOrTx } from "~/platform/db";
import { readBillingMessage } from "@soroi/suite/billing";
import { z } from "zod/v4";
import { getBillingOverview } from "~/features/billing/server/service";
import { workspaceAccess } from "~/features/workspaces/server/service";
import { canManageWorkspace } from "~/features/workspaces/workspaces";

const summaryRequest = z.object({ userId: z.uuid(), workspaceId: z.uuid() });

function answer(status: number, body: BillingSummary | { error: string }) {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

// Soroi Account's Billing page reads a workspace's billing here, with a message signed with the
// secret that only the two hold. Deploy checks the person's role itself, as it does for MCP calls.
export async function handleBillingSummary(
  request: Request,
  deps: { db: DbOrTx; secret: string; now?: Date },
) {
  if (!deps.secret) return answer(503, { error: "not_configured" });
  const message = readBillingMessage(
    deps.secret,
    "summary",
    "deploy",
    await request.text(),
    deps.now,
  );
  const asked = summaryRequest.safeParse(message?.data);
  if (!asked.success) return answer(401, { error: "invalid_message" });
  const { userId, workspaceId } = asked.data;
  const access = await workspaceAccess(deps.db, userId, workspaceId);
  if (!access.ok) {
    return answer(access.reason === "not_enabled" ? 404 : 403, {
      error: access.reason,
    });
  }
  if (!canManageWorkspace(access.role)) {
    return answer(403, { error: "not_manager" });
  }
  const overview = await getBillingOverview(deps.db, workspaceId, deps.now);
  return answer(200, {
    card: overview.card,
    company: {
      name: overview.businessDetails.companyName,
      vatId: overview.businessDetails.vatId,
      vatIdStatus: overview.businessDetails.vatIdStatus,
    },
    pastDueSince: overview.pastDueSince?.toISOString() ?? null,
    monthToDateCents: overview.monthToDateCents,
    projectedMonthCents: overview.projectedMonthCents,
    // Empty months and canceled invoices never reach the list; the check tells the compiler.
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
              hostedInvoiceUrl: invoice.hostedInvoiceUrl,
            },
          ],
    ),
  });
}
