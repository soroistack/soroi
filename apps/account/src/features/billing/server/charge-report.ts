import type pg from "pg";
import type { BillingApp } from "~/features/billing/server/app-message";
import { readAppMessage } from "~/features/billing/server/app-message";
import { chargeReport, recordCharge } from "~/features/billing/server/charges";

const REFUSED = { unknown_workspace: 404, different_charge: 409 } as const;

export async function handleChargeReport(
  request: Request,
  deps: { pool: pg.Pool; apps: BillingApp[]; now?: Date },
) {
  const message = await readAppMessage(request, "charge", deps.apps, deps.now);
  if (!message) {
    return Response.json({ error: "invalid_message" }, { status: 401 });
  }
  const report = chargeReport.safeParse(message.data);
  if (!report.success) {
    return Response.json(
      { error: "invalid_charge", fields: report.error.issues },
      { status: 400 },
    );
  }
  const result = await recordCharge(deps.pool, message.app, report.data);
  return result.ok
    ? Response.json({ repeated: result.repeated, netCents: result.netCents })
    : Response.json(
        { error: result.reason },
        { status: REFUSED[result.reason] },
      );
}
