import type { CardStatus } from "~/features/billing/billing";
import { identityQuery } from "~/features/accounts/server/service";

export async function readAccountBilling(workspaceIds: string[]) {
  const { rows } = await identityQuery<{
    workspaceId: string;
    cardStatus: CardStatus;
    pastDueSince: Date | null;
  }>(
    `select workspace_id as "workspaceId", card_status as "cardStatus", past_due_since as "pastDueSince"
     from billing.accounts where workspace_id = any($1::uuid[])`,
    [workspaceIds],
  );
  return new Map(rows.map((row) => [row.workspaceId, row]));
}

export async function listUnpaidWorkspaces() {
  const { rows } = await identityQuery<{
    workspaceId: string;
    pastDueSince: Date;
  }>(
    `select workspace_id as "workspaceId", past_due_since as "pastDueSince"
     from billing.accounts where past_due_since is not null`,
    [],
  );
  return new Map(rows.map((row) => [row.workspaceId, row.pastDueSince]));
}

export async function hasPaidInvoice(workspaceId: string) {
  const { rows } = await identityQuery(
    `select 1 from billing.invoices
     where workspace_id = $1 and month is not null and status = 'paid' limit 1`,
    [workspaceId],
  );
  return rows.length > 0;
}

export async function countCards() {
  const { rows } = await identityQuery<{ status: CardStatus; total: number }>(
    "select card_status as status, count(*)::int as total from billing.accounts group by card_status",
    [],
  );
  return new Map(rows.map((row) => [row.status, row.total]));
}

export async function monthlyInvoiceTotals(month: string) {
  const { rows } = await identityQuery<{
    status: string;
    count: number;
    cents: number;
  }>(
    `select status, count(*)::int as count, sum(net_cents)::float8 as cents
     from billing.invoices where month = $1 group by status`,
    [month],
  );
  return new Map(rows.map(({ status, ...total }) => [status, total]));
}

export async function paidPurchases(from: Date, until: Date) {
  const { rows } = await identityQuery<{ cents: number; invoices: number }>(
    `select coalesce(sum(net_cents), 0)::float8 as cents, count(*)::int as invoices
     from billing.invoices
     where app = 'deploy' and status = 'paid' and paid_at >= $1 and paid_at < $2`,
    [from, until],
  );
  return rows[0] ?? { cents: 0, invoices: 0 };
}
