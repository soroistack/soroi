import type pg from "pg";
import type {
  BillingEvent,
  StripeGateway,
} from "~/features/billing/server/stripe";
import { findAccount, saveAccount } from "~/features/billing/server/accounts";
import { removeCard, saveCard } from "~/features/billing/server/cards";
import {
  readStripeEvent,
  toBillingEvent,
} from "~/features/billing/server/stripe";

async function setMonthlyInvoicePaid(pool: pg.Pool, workspaceId: string) {
  await pool.query(
    `update billing.accounts set past_due_since = null, updated_at = now(),
       card_status = case card_status when 'failed' then 'active' else card_status end
     where workspace_id = $1 and not exists (
       select 1 from billing.invoices
       where workspace_id = $1 and month is not null and status = 'failed')`,
    [workspaceId],
  );
}

export async function applyBillingEvent(
  pool: pg.Pool,
  gateway: StripeGateway,
  event: BillingEvent,
) {
  switch (event.type) {
    case "card_added": {
      const account = await findAccount(
        pool,
        "stripeCustomerId",
        event.customerId,
      );
      const card = account && (await gateway.card(event.paymentMethodId));
      if (!account || !card) return;
      await gateway.makeDefaultCard(event.customerId, card.paymentMethodId);
      await saveCard(pool, account.workspaceId, card);
      return;
    }
    case "card_detached": {
      const account = await findAccount(
        pool,
        "stripePaymentMethodId",
        event.paymentMethodId,
      );
      if (account) await removeCard(pool, account.workspaceId);
      return;
    }
    case "invoice_paid": {
      const { rows } = await pool.query<{
        workspaceId: string;
        month: string | null;
      }>(
        `update billing.invoices set status = 'paid', paid_at = coalesce(paid_at, now())
         where stripe_invoice_id = $1 and status <> 'refunded'
         returning workspace_id as "workspaceId", month`,
        [event.stripeInvoiceId],
      );
      if (rows[0]?.month) {
        await setMonthlyInvoicePaid(pool, rows[0].workspaceId);
      }
      return;
    }
    case "invoice_payment_failed": {
      await pool.query(
        `with failed as (
           update billing.invoices set status = 'failed'
           where stripe_invoice_id = $1 and month is not null and status in ('draft', 'open', 'failed')
           returning workspace_id
         )
         update billing.accounts set card_status = 'failed', updated_at = now(),
           past_due_since = coalesce(past_due_since, now())
         from failed where accounts.workspace_id = failed.workspace_id`,
        [event.stripeInvoiceId],
      );
      return;
    }
    case "vat_id_checked": {
      const account = await findAccount(
        pool,
        "stripeCustomerId",
        event.customerId,
      );
      if (account?.vatId !== event.vatId) return;
      await saveAccount(pool, account.workspaceId, {
        vatIdStatus: event.status,
      });
      return;
    }
  }
}

export async function handleStripeWebhook(
  request: Request,
  deps: {
    pool: pg.Pool;
    gateway: StripeGateway | null;
    secret: string | undefined;
  },
) {
  const { pool, gateway, secret } = deps;
  if (!gateway || !secret) {
    return Response.json({ error: "not_configured" }, { status: 503 });
  }
  const stripeEvent = await readStripeEvent(
    await request.text(),
    request.headers.get("stripe-signature"),
    secret,
  );
  if (!stripeEvent) {
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }
  const event = toBillingEvent(stripeEvent);
  if (event) await applyBillingEvent(pool, gateway, event);
  return Response.json({ handled: event !== null });
}
