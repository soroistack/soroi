import type { BillingSummary } from "@soroi/suite/billing";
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
      hostedInvoiceUrl: z.url({ protocol: /^https$/ }).nullable(),
    }),
  ),
});

export type DeployBilling =
  | { state: "ready"; summary: BillingSummary }
  // Deploy is off for this workspace, so it has no servers and no billing.
  | { state: "off" }
  // The page must not show "no card" or "no invoices" when it only failed to ask.
  | { state: "unavailable" };

// Deploy still holds the card, company details and invoices (docs/plans/account-billing.md).
export async function readDeployBilling(
  person: { userId: string; workspaceId: string },
  deps: { url: string; secret: string | undefined },
): Promise<DeployBilling> {
  if (!deps.secret) return { state: "unavailable" };
  try {
    const response = await fetch(deps.url, {
      method: "POST",
      body: signBillingMessage(deps.secret, "summary", "deploy", person),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json();
    if (response.status === 404 && isNotEnabled(body)) return { state: "off" };
    if (!response.ok) throw new Error(`Deploy answered ${response.status}`);
    return { state: "ready", summary: billingSummary.parse(body) };
  } catch (error) {
    console.error("Reading billing from Deploy failed", error);
    return { state: "unavailable" };
  }
}

function isNotEnabled(body: unknown) {
  return z.object({ error: z.literal("not_enabled") }).safeParse(body).success;
}
