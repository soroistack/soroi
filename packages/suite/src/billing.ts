import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { SuiteAppId } from "./apps";

const VERSION = "sb1";
const MESSAGE_SECONDS = 60;

export type BillingPurpose = "usage" | "charge" | "purchase";

function signature(secret: string, purpose: BillingPurpose, app: SuiteAppId, body: string) {
  const key = Buffer.from(hkdfSync("sha256", secret, "", `soroi-billing:${purpose}:${app}`, 32));
  return createHmac("sha256", key).update(`${VERSION}.${body}`).digest("base64url");
}

export function signBillingMessage(
  secret: string,
  purpose: BillingPurpose,
  app: SuiteAppId,
  data: unknown,
  now = new Date(),
) {
  const expires = Math.floor(now.getTime() / 1000) + MESSAGE_SECONDS;
  const body = Buffer.from(JSON.stringify({ expires, data })).toString("base64url");
  return `${VERSION}.${body}.${signature(secret, purpose, app, body)}`;
}

export function readBillingMessage(
  secret: string,
  purpose: BillingPurpose,
  app: SuiteAppId,
  message: string,
  now = new Date(),
): { data: unknown } | null {
  const [version, body, given, extra] = message.split(".");
  if (version !== VERSION || !body || !given || extra !== undefined) return null;
  const expected = Buffer.from(signature(secret, purpose, app, body));
  const actual = Buffer.from(given);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  const { expires, data } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
    expires: number;
    data: unknown;
  };
  return expires * 1000 > now.getTime() ? { data } : null;
}

export type BillingUsage = { monthToDateCents: number; projectedMonthCents: number };

export type BillingCharge = {
  workspaceId: string;
  key: string;
  month: string;
  lines: { description: string; netCents: number }[];
};

export type PurchaseRequest =
  | {
      type: "pay";
      workspaceId: string;
      key: string;
      description: string;
      netCents: number;
      session: "on_session" | "off_session";
    }
  | { type: "void"; workspaceId: string; key: string }
  | { type: "refund"; workspaceId: string; invoiceId: string };

export type PurchaseInvoice = {
  id: string;
  netCents: number;
  taxCents: number;
  totalCents: number;
  clientSecret: string | null;
};

export type PurchaseResult =
  | { ok: true; invoice: PurchaseInvoice }
  | {
      ok: false;
      reason: "no_card" | "no_billing_address" | "declined" | "needs_authentication";
      message: string;
      invoice: PurchaseInvoice | null;
    };

export type VoidResult = { status: "void" } | { status: "paid"; invoiceId: string };

export type RefundResult = { creditNoteId: string };
