import type { SuiteAppId } from "@soroi/suite/apps";
import type { BillingPurpose } from "@soroi/suite/billing";
import { readBillingMessage } from "@soroi/suite/billing";

export type BillingApp = { app: SuiteAppId; secret: string };

export async function readAppMessage(
  request: Request,
  purpose: BillingPurpose,
  apps: BillingApp[],
  now?: Date,
) {
  const text = await request.text();
  for (const { app, secret } of apps) {
    const message = readBillingMessage(secret, purpose, app, text, now);
    if (message) return { app, data: message.data };
  }
  return null;
}
