# Billing in Soroi Account (KAA-138)

One place per workspace for the card, company details, VAT ID, invoices and what each app costs, shared by every Soroi app. Written 2026-12-23, rewritten 2027-01-02 when the whole of Deploy's billing moved.

**Built on branch `kaa-138-account-billing`:** everything below. **Not released**, and nobody is charged yet: Deploy's billing job is still switched off.

## Who does what

| Account | Apps (today only Deploy) |
| --- | --- |
| Stripe customer, card, company name, VAT ID | Prices, quotes, usage hours, quotas |
| One invoice per workspace and month, for all apps | The spend cap |
| Invoices for single purchases, like a domain | Reports of finished months and of purchases |
| Stripe keys and webhook, VAT, paid and unpaid state | What happens to resources when a bill stays unpaid |

Account's tables are in schema `billing` of the identity database. Deploy may read the card state, the unpaid date and invoice totals there, and nothing else. No other app has rights to it.

## How an app reports a month exactly once

1. The app saves the charge in its own database with its own id. Deploy has one `billing_period` row per workspace and month.
2. It sends `POST /api/billing/charges` and repeats the same message until it gets a 200.
3. Account saves it under the primary key `(app, key)`. A repeat, also at the same moment, gets a 200 and adds nothing.

```json
{
  "workspaceId": "…",
  "key": "period:<billing_period.id>",
  "month": "2026-12",
  "lines": [{ "description": "CX33 server in Falkenstein", "netCents": 899 }]
}
```

- **Same key, other content:** 409, and the first report stays. That is a bug in the app, so a person looks at it.
- **Rounding:** the app rounds each line to a whole cent. Account only adds. Half cents, zero and negative amounts are refused.
- **VAT:** amounts are without VAT, and a report with a VAT field is refused. Stripe Tax adds VAT once, on the invoice total.
- **Who may report:** the message is signed with a secret that only Account and that app hold. For Deploy that is `DEPLOY_RELAY_SECRET`. `AUTH_SECRET` does not work, because every app has it.

## The monthly invoice

A job in Account runs every 15 minutes. From day 2 (UTC) it puts every charge of past months that has no invoice into one `billing.invoices` row, unique per workspace and month. A charge that comes later goes on the next month's invoice.

Stripe may forget an idempotency key once it is 24 hours old, so the row stores the Stripe invoice id right after the draft is made, and every retry continues that draft. The draft has `auto_advance: false` until all its lines are in, so Stripe never charges half an invoice.

## Single purchases

A purchase that cannot be undone, such as a domain, is paid before it is ordered, on its own invoice: `POST /api/billing/purchases` with `pay`, `void` or `refund`. Account keeps one purchase per app and key, so a repeat never charges twice. `void` takes the key, so an app can also take back a payment whose answer got lost.

Still missing in Deploy's browser: the window for 3-D Secure. Account returns the secret for it. Without the window, a card whose bank asks cannot buy a domain.

## The invoice page

Customers see a Soroi invoice in Account, not Stripe's page. The number, lines, VAT and buyer come from Stripe once, when the invoice is final. The seller comes from `features/billing/seller.ts`. Account stores that copy, so a later change of the seller's address leaves old invoices as they were. It prints to PDF. Only "Pay now" on an unpaid invoice opens Stripe.

- **E-mails:** Stripe sends its own invoice e-mails when its settings say so. Turn them off when Account sends Soroi ones.

## Decisions

- **Who may see and change billing:** owners and admins. With owners only, an unpaid invoice waits for one person on holiday. Members see that the page exists, without numbers.
- **One invoice, not one per app:** one card payment and one document for the accountant, with a table per app.

## Release

1. **Account first.** Its migration makes the tables and gives Deploy its read rights. Deploy reads them as soon as it starts.
2. **Before Deploy:** check that `workspace_billing` has no `stripe_customer_id` in production. If it has, copy those rows to `billing.accounts` with the same `cus_…` first, so nobody enters a card twice.
3. **Deploy.** Remove its `STRIPE_*` and `VITE_STRIPE_PUBLISHABLE_KEY` values.
4. **Clean up, one release later:** a migration in Deploy drops `one_off_invoice`, the Stripe columns of `billing_period`, and every column of `workspace_billing` except the spend cap, the ceiling and the unpaid stage.

Without Stripe keys, Account says that Soroi does not take cards yet.

## Before the first real bill

Do these together. Each is the owner's decision.

1. **Stripe Tax:** origin in Estonia, registrations for Estonia and EU One-Stop Shop. Prices exclude VAT. Ask the accountant for the product tax code. `txcd_10000000` is the first guess.
2. **Keys in Account:** `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, all three or none. A restricted key needs write access to Customers, SetupIntents, PaymentMethods, Invoices, Invoice items, Credit notes, Refunds and PaymentIntents.
3. **Webhook:** `https://account.soroi.dev/api/billing/stripe` with `setup_intent.succeeded`, `payment_method.detached`, `invoice.paid`, `invoice.payment_failed` and `customer.tax_id.updated`.
4. **Deploy:** add `billingJob` to `platform/jobs.ts` and `billingGuards` to the operations engine. The job reports every workspace that has a card.
5. **Deleting a workspace** must be refused while it has running paid resources or an unpaid invoice.
6. Run one month in Stripe's test mode, then one with your own card.

## Later, on top of this

- Plans (KAA-23) are charges that Account makes itself. A paid plan for a **person** needs a payer that is not a workspace, so the customer table must allow both.
- Storage (KAA-99) is a report of bytes, not money. It gets its own table when the limits are built.
