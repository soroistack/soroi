// Signed messages about money between Account and the Soroi apps that cost money. The whole message is signed,
// so nobody can change an amount or a workspace on the way. Import it only in server code.
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import type { SuiteAppId } from "./apps";

const VERSION = "sb1";
const MESSAGE_SECONDS = 60;

// summary: Account asks the app for a workspace's billing. charge: the app reports a charge to Account.
export type BillingPurpose = "summary" | "charge";

// The purpose and the app are part of the key, so a message never works on another route or as another app.
function signature(secret: string, purpose: BillingPurpose, app: SuiteAppId, body: string) {
  const key = Buffer.from(hkdfSync("sha256", secret, "", `soroi-billing:${purpose}:${app}`, 32));
  return createHmac("sha256", key).update(`${VERSION}.${body}`).digest("base64url");
}

/** `secret` is one that only Account and `app` hold. Never AUTH_SECRET: every app has it. */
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

/** The data of a message with a good signature that has not expired, else null. The caller checks its shape. */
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

/** One invoice on Account's Billing page. */
export type BillingInvoice = {
  id: string;
  // "2026-11" for a monthly invoice, null for a single purchase such as a domain.
  month: string | null;
  description: string | null;
  date: string;
  status: "pending" | "open" | "paid" | "failed" | "refunded";
  // Excl. VAT.
  netCents: number;
  // Null when the app does not know it: Stripe adds the VAT on the monthly invoice.
  taxCents: number | null;
  hostedInvoiceUrl: string | null;
};

/** What Deploy tells Account about one workspace. No Stripe ids, net costs or resource names. */
export type BillingSummary = {
  card: { status: "none" | "active" | "failed"; brand: string | null; last4: string | null };
  company: {
    name: string | null;
    vatId: string | null;
    vatIdStatus: "pending" | "verified" | "unverified" | "unavailable" | null;
  };
  // When the first payment that is still unpaid failed. Null when everything is paid.
  pastDueSince: string | null;
  monthToDateCents: number;
  projectedMonthCents: number;
  invoices: BillingInvoice[];
};
