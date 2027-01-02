import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { SuiteAppId } from "./apps";

const VERSION = "sb1";
const MESSAGE_SECONDS = 60;

export type BillingPurpose = "summary" | "invoice" | "charge";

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

export type BillingInvoice = {
  id: string;
  month: string | null;
  description: string | null;
  date: string;
  status: "pending" | "open" | "paid" | "failed" | "refunded";
  netCents: number;
  taxCents: number | null;
  hasDocument: boolean;
};

export type BillingInvoiceDocument = {
  number: string;
  month: string | null;
  issuedAt: string;
  paidAt: string | null;
  status: "open" | "paid" | "refunded" | "void";
  seller: { name: string | null; vatId: string | null };
  buyer: { name: string | null; address: string[]; vatId: string | null };
  lines: { description: string; netCents: number }[];
  netCents: number;
  taxes: { percent: number; cents: number }[];
  reverseCharge: boolean;
  totalCents: number;
  payUrl: string | null;
};

export type BillingSummary = {
  card: { status: "none" | "active" | "failed"; brand: string | null; last4: string | null };
  company: {
    name: string | null;
    vatId: string | null;
    vatIdStatus: "pending" | "verified" | "unverified" | "unavailable" | null;
  };
  pastDueSince: string | null;
  monthToDateCents: number;
  projectedMonthCents: number;
  invoices: BillingInvoice[];
};
