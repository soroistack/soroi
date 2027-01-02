# Billing in Soroi Account (KAA-138)

One place per workspace for the card, company details, VAT ID, invoices and what each app costs. Written 2026-12-23.

**Built now:** the Billing page (reads Deploy), Soroi's own invoice page and the charge interface (apps report, Account saves). Account takes no money yet, and Deploy charges as before.

## Where things live

| What | Today | After the move |
| --- | --- | --- |
| Stripe customer | `workspace_billing` in Deploy | Account, one per workspace, the **same** `cus_…` |
| Card | Stripe. Deploy keeps brand, last 4 digits and the payment method id | Stripe. Account keeps the same three |
| Company name, VAT ID | `workspace_billing`, copied to the Stripe customer | Account, copied to the Stripe customer |
| Invoices | Stripe. Deploy has `billing_period` and `one_off_invoice` | Stripe. Account keeps the new ones, Deploy keeps its old ones |
| Charges | Only inside Deploy | `billing.charges` in Account |
| Prices, quotes, usage hours, spend cap | Deploy | Deploy. They need Deploy's data |

Account's tables are in schema `billing` of the identity database. Other apps get no rights to it. Only Account holds the Stripe key after the move.

## How an app reports a charge exactly once

1. The app saves the charge in its own database with its own id. Deploy already does this: `billing_period` has one row per workspace and month.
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
- **VAT:** amounts are without VAT, and a report with a VAT field is refused. Stripe Tax adds VAT once, on the invoice total. One invoice also means one rounding.
- **Who may report:** the message is signed with a secret that only Account and that app hold. Today that is Deploy with `DEPLOY_RELAY_SECRET`. `AUTH_SECRET` does not work, because every app has it.

Collecting, in the next part: a `billing.invoices` row, unique per workspace and month, takes the charges that have no invoice. Stripe may forget an idempotency key once it is 24 hours old, so the row stores the Stripe invoice id right after the draft is made, and every retry continues that draft. The draft has `auto_advance: false` until all its lines are in.

## The invoice page

Customers see a Soroi invoice in Account, not Stripe's page. Stripe stays the source of the number, lines, VAT, seller and buyer, so there is one legal invoice and the two can never differ. The page is read live through Deploy and prints to PDF. Only "Pay now" on an unpaid invoice opens Stripe.

- **Still missing:** the seller's registry code and address. Stripe does not give them on the invoice.
- **E-mails:** Stripe sends its own invoice e-mails when its settings say so. Turn them off when Account sends Soroi ones.

## Open questions, answered

**Who may see and change billing?** Owners and admins. Deploy's billing has the same rule today, and the branch for KAA-139 keeps it. With owners only, an unpaid invoice waits for one person on holiday. Members see that the page exists, without numbers.

**One invoice or one per app?** One invoice per workspace and month, with the lines grouped by app. That is one card payment and one document for the accountant. The exception is a purchase that cannot be undone, such as a domain: it is paid before it is ordered, on its own invoice.

**How do Deploy customers move without a second charge?** See the next section.

## The move

The Stripe account stays the same, so cards and customers do not move inside Stripe. Nobody enters a card again.

1. **Now:** Account reads Deploy.
2. **Compare:** Deploy also reports each finished month to Account. Account collects nothing. Both totals must match for at least one full month.
3. **Copy:** `workspace_billing` goes to Account with the same `cus_…`, card and VAT ID. Account never creates a customer for a workspace that has one.
4. **Switch, per workspace, at a month's start:** the workspace gets a `collect_from` month in Account, for example `2027-03`. Deploy invoices only months before it. Account collects only that month and later. A month has one owner, so it cannot be charged twice. Before the switch, every older Deploy month must be out of `pending`.
5. **Webhook:** Stripe calls Account. Events of old Deploy invoices carry `billingPeriodId`, so Account passes them on to Deploy until those are paid.
6. **Domains:** they switch last, because they need the payment answer at once, with 3-D Secure in the browser.
7. **Clean up:** Deploy loses its Stripe key, card code and customer columns.

To go back, set `collect_from` to a later month. A month that Account has invoiced stays with Account.

## Fix before anyone is charged

- **Deploy has no Stripe webhook route.** It was removed on 2026-11-10 (`dedcc175`), so a paid or failed invoice is never recorded. The new route goes into Account.
- **Deploy's monthly invoice draft uses `auto_advance: true`.** If Deploy stops halfway, Stripe may finalize and charge the unfinished draft after about an hour. A retry after the 24 hours would then make a second invoice.
- **Deploy retries only last month.** An invoice that is still `pending` when the next month ends is never sent.
- **Deleting a workspace** must be refused while it has running paid resources or an unpaid invoice. The people lose access at once, but Deploy's usage goes on.

## Later, on top of this

- Plans (KAA-23) are charges that Account makes itself. A paid plan for a **person** needs a payer that is not a workspace, so the customer table must allow both.
- Storage (KAA-99) is a report of bytes, not money. It gets its own table when the limits are built.
