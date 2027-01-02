import type { BillingApp } from "~/features/billing/server/app-message";
import { env } from "~/platform/env";

export const billingApps: BillingApp[] = env.DEPLOY_RELAY_SECRET
  ? [{ app: "deploy", secret: env.DEPLOY_RELAY_SECRET }]
  : [];
