import type {
  BillingCharge,
  BillingPurpose,
  PurchaseRequest,
  PurchaseResult,
  RefundResult,
  VoidResult,
} from "@soroi/suite/billing";
import { signBillingMessage } from "@soroi/suite/billing";
import { appUrl } from "@soroi/suite/urls";
import { env } from "~/platform/env";

const TIMEOUT_MS = 60_000;

type Pay = Extract<PurchaseRequest, { type: "pay" }>;
type Void = Extract<PurchaseRequest, { type: "void" }>;
type Refund = Extract<PurchaseRequest, { type: "refund" }>;

export interface ChargeGateway {
  pay: (request: Omit<Pay, "type">) => Promise<PurchaseResult>;
  void: (request: Omit<Void, "type">) => Promise<VoidResult>;
  refund: (request: Omit<Refund, "type">) => Promise<RefundResult>;
}

async function askAccount<Answer>(
  path: string,
  purpose: BillingPurpose,
  data: BillingCharge | PurchaseRequest,
) {
  const response = await fetch(appUrl("account", env.SOROI_DOMAIN, path), {
    method: "POST",
    body: signBillingMessage(env.DEPLOY_RELAY_SECRET, purpose, "deploy", data),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `Soroi Account answered ${response.status} to a billing ${purpose}.`,
    );
  }
  return (await response.json()) as Answer;
}

export async function reportCharge(charge: BillingCharge) {
  await askAccount("/api/billing/charges", "charge", charge);
}

export function accountBillingUrl(invoiceId?: string) {
  return appUrl(
    "account",
    env.SOROI_DOMAIN,
    invoiceId ? `/billing/${invoiceId}` : "/billing",
  );
}

export function accountCharges(): ChargeGateway | null {
  if (!env.DEPLOY_RELAY_SECRET) return null;
  const ask = <Answer>(request: PurchaseRequest) =>
    askAccount<Answer>("/api/billing/purchases", "purchase", request);
  return {
    pay: (request) => ask<PurchaseResult>({ type: "pay", ...request }),
    void: (request) => ask<VoidResult>({ type: "void", ...request }),
    refund: (request) => ask<RefundResult>({ type: "refund", ...request }),
  };
}
