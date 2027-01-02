import type pg from "pg";
import type {
  BillingInvoice,
  InvoiceDocument,
  InvoiceView,
} from "~/features/billing/billing";

type InvoiceRow = {
  id: string;
  month: string | null;
  description: string | null;
  status: BillingInvoice["status"] | "void";
  netCents: number;
  document: InvoiceDocument | null;
  paidAt: Date | null;
  createdAt: Date;
};

const SELECT = `select id, month, description, status, net_cents as "netCents",
  document, paid_at as "paidAt", created_at as "createdAt" from billing.invoices`;

export async function listInvoices(
  pool: pg.Pool,
  workspaceId: string,
): Promise<BillingInvoice[]> {
  const { rows } = await pool.query<
    InvoiceRow & { status: BillingInvoice["status"] }
  >(
    `${SELECT} where workspace_id = $1
       and case when month is null then status in ('paid', 'refunded') else status <> 'void' end
     order by created_at desc limit 200`,
    [workspaceId],
  );
  return rows.map((row) => ({
    id: row.id,
    month: row.month,
    description: row.description,
    date: row.document?.issuedAt ?? row.createdAt.toISOString(),
    status: row.status,
    netCents: row.netCents,
    totalCents: row.document?.totalCents ?? null,
  }));
}

export async function readInvoice(
  pool: pg.Pool,
  workspaceId: string,
  id: string,
): Promise<InvoiceView | null> {
  const { rows } = await pool.query<InvoiceRow>(
    `${SELECT} where id::text = $1 and workspace_id = $2`,
    [id, workspaceId],
  );
  const row = rows[0];
  if (!row?.document) return null;
  const status =
    row.status === "draft" || row.status === "failed" ? "open" : row.status;
  return {
    ...row.document,
    payUrl: status === "open" ? row.document.payUrl : null,
    month: row.month,
    paidAt: row.paidAt?.toISOString() ?? null,
    status,
  };
}
