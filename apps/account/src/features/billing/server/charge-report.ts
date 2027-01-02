import type { SuiteAppId } from "@soroi/suite/apps";
import type pg from "pg";
import { readBillingMessage } from "@soroi/suite/billing";
import { chargeReport, recordCharge } from "~/features/billing/server/charges";

export type Reporter = { app: SuiteAppId; secret: string };

const REFUSED = { unknown_workspace: 404, different_charge: 409 } as const;

export async function handleChargeReport(
  request: Request,
  deps: { pool: pg.Pool; reporters: Reporter[]; now?: Date },
) {
  const text = await request.text();
  for (const { app, secret } of deps.reporters) {
    const message = readBillingMessage(secret, "charge", app, text, deps.now);
    if (!message) continue;
    const report = chargeReport.safeParse(message.data);
    if (!report.success) {
      return Response.json(
        { error: "invalid_charge", fields: report.error.issues },
        { status: 400 },
      );
    }
    const result = await recordCharge(deps.pool, app, report.data);
    return result.ok
      ? Response.json({
          repeated: result.repeated,
          netCents: result.netCents,
        })
      : Response.json(
          { error: result.reason },
          { status: REFUSED[result.reason] },
        );
  }
  return Response.json({ error: "invalid_message" }, { status: 401 });
}
