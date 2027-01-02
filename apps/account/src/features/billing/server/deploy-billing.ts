import type {
  BillingInvoiceDocument,
  BillingPurpose,
  BillingSummary,
} from "@soroi/suite/billing";
import { signBillingMessage } from "@soroi/suite/billing";
import { z } from "zod/v4";

const TIMEOUT_MS = 5000;

const billingSummary: z.ZodType<BillingSummary> = z.object({
  card: z.object({
    status: z.enum(["none", "active", "failed"]),
    brand: z.string().nullable(),
    last4: z.string().nullable(),
  }),
  company: z.object({
    name: z.string().nullable(),
    vatId: z.string().nullable(),
    vatIdStatus: z
      .enum(["pending", "verified", "unverified", "unavailable"])
      .nullable(),
  }),
  pastDueSince: z.iso.datetime().nullable(),
  monthToDateCents: z.int(),
  projectedMonthCents: z.int(),
  invoices: z.array(
    z.object({
      id: z.string(),
      month: z.string().nullable(),
      description: z.string().nullable(),
      date: z.iso.datetime(),
      status: z.enum(["pending", "open", "paid", "failed", "refunded"]),
      netCents: z.int(),
      taxCents: z.int().nullable(),
      hasDocument: z.boolean(),
    }),
  ),
});

const invoiceDocument: z.ZodType<BillingInvoiceDocument> = z.object({
  number: z.string(),
  month: z.string().nullable(),
  issuedAt: z.iso.datetime(),
  paidAt: z.iso.datetime().nullable(),
  status: z.enum(["open", "paid", "refunded", "void"]),
  seller: z.object({
    name: z.string().nullable(),
    vatId: z.string().nullable(),
  }),
  buyer: z.object({
    name: z.string().nullable(),
    address: z.array(z.string()),
    vatId: z.string().nullable(),
  }),
  lines: z.array(z.object({ description: z.string(), netCents: z.int() })),
  netCents: z.int(),
  taxes: z.array(z.object({ percent: z.number(), cents: z.int() })),
  reverseCharge: z.boolean(),
  totalCents: z.int(),
  payUrl: z.url({ protocol: /^https$/ }).nullable(),
});

export type DeployBilling =
  | { state: "ready"; summary: BillingSummary }
  | { state: "off" }
  | { state: "unavailable" };

export type DeployInvoice =
  | { state: "ready"; invoice: BillingInvoiceDocument }
  | { state: "missing" }
  | { state: "unavailable" };

type Person = { userId: string; workspaceId: string };
type DeployAccess = { url: string; secret: string | undefined };

async function askDeploy(
  purpose: BillingPurpose,
  data: Person,
  deps: DeployAccess,
) {
  if (!deps.secret) return null;
  const response = await fetch(deps.url, {
    method: "POST",
    body: signBillingMessage(deps.secret, purpose, "deploy", data),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: response.status, body: (await response.json()) as unknown };
}

function isRefusal(
  answer: { status: number; body: unknown },
  error: "not_enabled" | "no_invoice",
) {
  return (
    answer.status === 404 &&
    z.object({ error: z.literal(error) }).safeParse(answer.body).success
  );
}

export async function readDeployBilling(
  person: Person,
  deps: DeployAccess,
): Promise<DeployBilling> {
  try {
    const answer = await askDeploy("summary", person, deps);
    if (!answer) return { state: "unavailable" };
    if (isRefusal(answer, "not_enabled")) return { state: "off" };
    if (answer.status !== 200) {
      throw new Error(`Deploy answered ${answer.status}`);
    }
    return { state: "ready", summary: billingSummary.parse(answer.body) };
  } catch (error) {
    console.error("Reading billing from Deploy failed", error);
    return { state: "unavailable" };
  }
}

export async function readDeployInvoice(
  request: Person & { invoiceId: string },
  deps: DeployAccess,
): Promise<DeployInvoice> {
  try {
    const answer = await askDeploy("invoice", request, deps);
    if (!answer) return { state: "unavailable" };
    if (isRefusal(answer, "no_invoice") || isRefusal(answer, "not_enabled")) {
      return { state: "missing" };
    }
    if (answer.status !== 200) {
      throw new Error(`Deploy answered ${answer.status}`);
    }
    return { state: "ready", invoice: invoiceDocument.parse(answer.body) };
  } catch (error) {
    console.error("Reading an invoice from Deploy failed", error);
    return { state: "unavailable" };
  }
}
