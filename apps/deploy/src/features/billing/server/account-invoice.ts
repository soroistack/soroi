import type { BillingInvoiceDocument } from "@soroi/suite/billing";
import type { AccountRequestDeps } from "~/features/billing/server/account-request";
import type { InvoiceReader } from "~/features/billing/server/stripe";
import type { DbOrTx } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  answerAccount,
  readManagerRequest,
} from "~/features/billing/server/account-request";
import { BillingPeriod, OneOffInvoice } from "~/features/billing/server/schema";

const invoiceRequest = z.object({ invoiceId: z.uuid() });

async function findInvoice(db: DbOrTx, workspaceId: string, id: string) {
  const [period] = await db
    .select({
      stripeInvoiceId: BillingPeriod.stripeInvoiceId,
      month: BillingPeriod.month,
    })
    .from(BillingPeriod)
    .where(
      and(eq(BillingPeriod.id, id), eq(BillingPeriod.workspaceId, workspaceId)),
    );
  if (period) return { ...period, refunded: false };
  const [oneOff] = await db
    .select({
      stripeInvoiceId: OneOffInvoice.stripeInvoiceId,
      status: OneOffInvoice.status,
    })
    .from(OneOffInvoice)
    .where(
      and(eq(OneOffInvoice.id, id), eq(OneOffInvoice.workspaceId, workspaceId)),
    );
  return oneOff
    ? {
        stripeInvoiceId: oneOff.stripeInvoiceId,
        month: null,
        refunded: oneOff.status === "refunded",
      }
    : null;
}

export async function handleBillingInvoice(
  request: Request,
  deps: AccountRequestDeps & { invoices: InvoiceReader | null },
) {
  const asked = await readManagerRequest(request, "invoice", deps);
  if (!asked.ok) return asked.response;
  const wanted = invoiceRequest.safeParse(asked.data);
  const found = wanted.success
    ? await findInvoice(deps.db, asked.workspaceId, wanted.data.invoiceId)
    : null;
  if (!found?.stripeInvoiceId) {
    return answerAccount(404, { error: "no_invoice" });
  }
  if (!deps.invoices) return answerAccount(503, { error: "not_configured" });
  const invoice = await deps.invoices.invoiceDocument(found.stripeInvoiceId);
  const document: BillingInvoiceDocument = {
    ...invoice,
    month: found.month,
    status: found.refunded ? "refunded" : invoice.status,
  };
  return answerAccount(200, document);
}
