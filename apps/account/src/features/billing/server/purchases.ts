import type { SuiteAppId } from "@soroi/suite/apps";
import type {
  PurchaseInvoice,
  PurchaseRequest,
  PurchaseResult,
  RefundResult,
  VoidResult,
} from "@soroi/suite/billing";
import type pg from "pg";
import type {
  StripeGateway,
  StripeInvoice,
} from "~/features/billing/server/stripe";
import { readAccount } from "~/features/billing/server/accounts";

type Pay = Extract<PurchaseRequest, { type: "pay" }>;

type PurchaseRow = {
  id: string;
  workspaceId: string;
  status: "draft" | "open" | "paid" | "failed" | "void" | "refunded";
  netCents: number;
  stripeInvoiceId: string | null;
  creditNoteId: string | null;
};

const SELECT = `select id, workspace_id as "workspaceId", status, net_cents as "netCents",
  stripe_invoice_id as "stripeInvoiceId", credit_note_id as "creditNoteId"
  from billing.invoices`;

async function claimPurchase(pool: pg.Pool, app: SuiteAppId, request: Pay) {
  await pool.query(
    `insert into billing.invoices (workspace_id, app, purchase_key, description, net_cents)
     values ($1, $2, $3, $4, $5)
     on conflict (app, purchase_key) where status <> 'void' do nothing`,
    [
      request.workspaceId,
      app,
      request.key,
      request.description,
      request.netCents,
    ],
  );
  const { rows } = await pool.query<PurchaseRow>(
    `${SELECT} where app = $1 and purchase_key = $2 and status <> 'void'`,
    [app, request.key],
  );
  const row = rows[0];
  if (
    !row ||
    row.workspaceId !== request.workspaceId ||
    row.netCents !== request.netCents
  ) {
    throw new Error(`Purchase ${request.key} has another owner or price.`);
  }
  return row;
}

async function findPurchase(
  pool: pg.Pool,
  app: SuiteAppId,
  request: { workspaceId: string; invoiceId: string },
) {
  const { rows } = await pool.query<PurchaseRow>(
    `${SELECT} where id = $1 and app = $2 and workspace_id = $3`,
    [request.invoiceId, app, request.workspaceId],
  );
  const row = rows[0];
  if (!row?.stripeInvoiceId) {
    throw new Error(`There is no purchase ${request.invoiceId}.`);
  }
  return { ...row, stripeInvoiceId: row.stripeInvoiceId };
}

async function recordPayment(
  pool: pg.Pool,
  id: string,
  payment: StripeInvoice["payment"],
) {
  if (payment === "succeeded") {
    await pool.query(
      "update billing.invoices set status = 'paid', paid_at = now() where id = $1 and status in ('draft', 'open', 'failed')",
      [id],
    );
  } else if (payment === "void") {
    await pool.query(
      "update billing.invoices set status = 'void' where id = $1 and status in ('draft', 'open', 'failed')",
      [id],
    );
  }
}

function invoiceAnswer(id: string, invoice: StripeInvoice): PurchaseInvoice {
  return {
    id,
    netCents: invoice.netCents,
    taxCents: invoice.taxCents,
    totalCents: invoice.totalCents,
    clientSecret: invoice.clientSecret,
  };
}

function refused(id: string, invoice: StripeInvoice): PurchaseResult {
  if (invoice.payment === "requires_action") {
    return {
      ok: false,
      reason: "needs_authentication",
      message:
        invoice.failureMessage ??
        "Your bank wants to confirm this payment. Confirm it in the window that opens.",
      invoice: invoiceAnswer(id, invoice),
    };
  }
  return {
    ok: false,
    reason: "declined",
    message:
      invoice.payment === "processing"
        ? "The payment is still processing. Try again in a minute."
        : (invoice.failureMessage ?? "The card was declined."),
    invoice: invoiceAnswer(id, invoice),
  };
}

export async function payPurchase(
  pool: pg.Pool,
  gateway: StripeGateway,
  app: SuiteAppId,
  request: Pay,
): Promise<PurchaseResult> {
  const account = await readAccount(pool, request.workspaceId);
  const customerId = account.stripeCustomerId;
  const paymentMethodId = account.stripePaymentMethodId;
  if (account.cardStatus !== "active" || !customerId || !paymentMethodId) {
    return {
      ok: false,
      reason: "no_card",
      message: "Add a card in Soroi Account first, under Billing.",
      invoice: null,
    };
  }
  const purchase = await claimPurchase(pool, app, request);
  if (purchase.status === "refunded") {
    return {
      ok: false,
      reason: "declined",
      message: "This purchase was refunded. Start it again.",
      invoice: null,
    };
  }

  let { stripeInvoiceId } = purchase;
  if (!stripeInvoiceId) {
    const draft = await gateway.createDraft({
      customerId,
      workspaceId: request.workspaceId,
      invoiceId: purchase.id,
    });
    stripeInvoiceId = draft.id;
    await pool.query(
      "update billing.invoices set stripe_invoice_id = $2 where id = $1",
      [purchase.id, stripeInvoiceId],
    );
  }
  if (purchase.status === "draft") {
    const sent = await gateway.finalizeDraft({
      stripeInvoiceId,
      customerId,
      lines: [
        {
          app,
          description: request.description,
          netCents: request.netCents,
        },
      ],
      chargeAutomatically: false,
    });
    if (!sent.ok) {
      await pool.query("delete from billing.invoices where id = $1", [
        purchase.id,
      ]);
      await gateway.deleteDraft(stripeInvoiceId);
      return {
        ok: false,
        reason: "no_billing_address",
        message:
          "VAT needs your billing address. Add your card again in Soroi Account, under Billing, with its address.",
        invoice: null,
      };
    }
    await pool.query(
      `update billing.invoices set document = $2,
         status = case status when 'draft' then 'open' else status end
       where id = $1`,
      [purchase.id, await gateway.invoiceDocument(stripeInvoiceId)],
    );
  }

  const offSession = request.session === "off_session";
  let invoice = await gateway.invoice(stripeInvoiceId);
  const waitsForBrowser = invoice.payment === "requires_action" && !offSession;
  if (
    invoice.payment !== "succeeded" &&
    invoice.payment !== "void" &&
    !waitsForBrowser
  ) {
    invoice = await gateway.payInvoice({
      stripeInvoiceId,
      paymentMethodId,
      offSession,
    });
  }
  const attempt = invoice;
  if (offSession && invoice.payment !== "succeeded") {
    invoice = await gateway.voidInvoice(stripeInvoiceId);
  }
  await recordPayment(pool, purchase.id, invoice.payment);
  return invoice.payment === "succeeded"
    ? { ok: true, invoice: invoiceAnswer(purchase.id, invoice) }
    : refused(purchase.id, attempt);
}

export async function voidPurchase(
  pool: pg.Pool,
  gateway: StripeGateway,
  app: SuiteAppId,
  request: { workspaceId: string; key: string },
): Promise<VoidResult> {
  const { rows } = await pool.query<PurchaseRow>(
    `${SELECT} where app = $1 and purchase_key = $2 and workspace_id = $3 and status <> 'void'`,
    [app, request.key, request.workspaceId],
  );
  const purchase = rows[0];
  if (!purchase) return { status: "void" };
  if (purchase.status === "draft" || !purchase.stripeInvoiceId) {
    await recordPayment(pool, purchase.id, "void");
    return { status: "void" };
  }
  let invoice = await gateway.invoice(purchase.stripeInvoiceId);
  if (invoice.payment !== "succeeded" && invoice.payment !== "void") {
    invoice = await gateway.voidInvoice(purchase.stripeInvoiceId);
  }
  await recordPayment(pool, purchase.id, invoice.payment);
  return invoice.payment === "succeeded"
    ? { status: "paid", invoiceId: purchase.id }
    : { status: "void" };
}

export async function refundPurchase(
  pool: pg.Pool,
  gateway: StripeGateway,
  app: SuiteAppId,
  request: { workspaceId: string; invoiceId: string },
): Promise<RefundResult> {
  const purchase = await findPurchase(pool, app, request);
  if (purchase.creditNoteId) return { creditNoteId: purchase.creditNoteId };
  const refund = await gateway.refundInvoice({
    stripeInvoiceId: purchase.stripeInvoiceId,
    idempotencyKey: `soroi-refund-${purchase.id}`,
  });
  await pool.query(
    "update billing.invoices set status = 'refunded', credit_note_id = $2 where id = $1",
    [purchase.id, refund.creditNoteId],
  );
  return refund;
}
