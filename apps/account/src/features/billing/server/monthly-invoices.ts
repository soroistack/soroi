import type pg from "pg";
import type {
  InvoiceLine,
  StripeGateway,
} from "~/features/billing/server/stripe";

const APPS_REPORT_UNTIL_DAY = 1;

function previousMonth(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString()
    .slice(0, 7);
}

async function gatherCharges(pool: pg.Pool, month: string) {
  const { rows } = await pool.query<{ workspaceId: string }>(
    `select distinct charges.workspace_id as "workspaceId"
     from billing.charges join billing.accounts using (workspace_id)
     where charges.invoice_id is null and charges.month <= $1
       and accounts.stripe_customer_id is not null`,
    [month],
  );
  for (const { workspaceId } of rows) {
    await pool.query(
      `with invoice as (
         insert into billing.invoices (workspace_id, month, net_cents)
         select $1::uuid, $2::text, sum(net_cents) from billing.charges
         where workspace_id = $1 and month <= $2 and invoice_id is null
         having count(*) > 0
         on conflict (workspace_id, month) do nothing
         returning id
       )
       update billing.charges set invoice_id = invoice.id from invoice
       where workspace_id = $1 and month <= $2 and invoice_id is null`,
      [workspaceId, month],
    );
  }
}

type Draft = {
  id: string;
  workspaceId: string;
  stripeInvoiceId: string | null;
  customerId: string;
};

async function linesOf(pool: pg.Pool, invoiceId: string) {
  const { rows } = await pool.query<InvoiceLine>(
    `select app, line->>'description' as description, (line->>'netCents')::int as "netCents"
     from billing.charges, jsonb_array_elements(lines) with ordinality as entry(line, position)
     where invoice_id = $1 order by app, month, charge_key, position`,
    [invoiceId],
  );
  return rows;
}

async function sendInvoice(
  pool: pg.Pool,
  gateway: StripeGateway,
  draft: Draft,
) {
  let { stripeInvoiceId } = draft;
  if (!stripeInvoiceId) {
    const created = await gateway.createDraft({
      customerId: draft.customerId,
      workspaceId: draft.workspaceId,
      invoiceId: draft.id,
    });
    stripeInvoiceId = created.id;
    await pool.query(
      "update billing.invoices set stripe_invoice_id = $2 where id = $1",
      [draft.id, stripeInvoiceId],
    );
  }
  const sent = await gateway.finalizeDraft({
    stripeInvoiceId,
    customerId: draft.customerId,
    lines: await linesOf(pool, draft.id),
    chargeAutomatically: true,
  });
  if (!sent.ok) {
    console.warn(
      `Invoice ${draft.id} waits: the customer has no billing address.`,
    );
    return;
  }
  await pool.query(
    `update billing.invoices set document = $2,
       status = case status when 'draft' then 'open' else status end
     where id = $1`,
    [draft.id, await gateway.invoiceDocument(stripeInvoiceId)],
  );
}

async function sendInvoices(pool: pg.Pool, gateway: StripeGateway) {
  const { rows } = await pool.query<Draft>(
    `select invoices.id, workspace_id as "workspaceId",
       stripe_invoice_id as "stripeInvoiceId", stripe_customer_id as "customerId"
     from billing.invoices join billing.accounts using (workspace_id)
     where month is not null and document is null`,
  );
  for (const draft of rows) {
    try {
      await sendInvoice(pool, gateway, draft);
    } catch (error) {
      console.error(`Invoice ${draft.id} could not be sent`, error);
    }
  }
}

export async function runMonthlyInvoices(
  pool: pg.Pool,
  gateway: StripeGateway,
  now = new Date(),
) {
  const client = await pool.connect();
  try {
    const { rows } = await client.query<{ locked: boolean }>(
      "select pg_try_advisory_lock(hashtext('billing.monthly-invoices')) as locked",
    );
    if (!rows[0]?.locked) return;
    try {
      if (now.getUTCDate() > APPS_REPORT_UNTIL_DAY) {
        await gatherCharges(pool, previousMonth(now));
      }
      await sendInvoices(pool, gateway);
    } finally {
      await client.query(
        "select pg_advisory_unlock(hashtext('billing.monthly-invoices'))",
      );
    }
  } finally {
    client.release();
  }
}
