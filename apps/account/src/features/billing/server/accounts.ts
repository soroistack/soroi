import type pg from "pg";
import type { BillingCard, VatIdStatus } from "~/features/billing/billing";

const COLUMNS = {
  stripeCustomerId: "stripe_customer_id",
  stripePaymentMethodId: "stripe_payment_method_id",
  cardStatus: "card_status",
  cardBrand: "card_brand",
  cardLast4: "card_last4",
  companyName: "company_name",
  vatId: "vat_id",
  vatIdStatus: "vat_id_status",
  pastDueSince: "past_due_since",
} as const;

export type BillingAccount = {
  workspaceId: string;
  stripeCustomerId: string | null;
  stripePaymentMethodId: string | null;
  cardStatus: BillingCard["status"];
  cardBrand: string | null;
  cardLast4: string | null;
  companyName: string | null;
  vatId: string | null;
  vatIdStatus: VatIdStatus | null;
  pastDueSince: Date | null;
};

const SELECT = `select workspace_id as "workspaceId", ${Object.entries(COLUMNS)
  .map(([key, column]) => `${column} as "${key}"`)
  .join(", ")} from billing.accounts`;

export async function readAccount(
  pool: pg.Pool,
  workspaceId: string,
): Promise<BillingAccount> {
  const { rows } = await pool.query<BillingAccount>(
    `${SELECT} where workspace_id = $1`,
    [workspaceId],
  );
  return (
    rows[0] ?? {
      workspaceId,
      stripeCustomerId: null,
      stripePaymentMethodId: null,
      cardStatus: "none",
      cardBrand: null,
      cardLast4: null,
      companyName: null,
      vatId: null,
      vatIdStatus: null,
      pastDueSince: null,
    }
  );
}

export async function findAccount(
  pool: pg.Pool,
  key: "stripeCustomerId" | "stripePaymentMethodId",
  value: string,
) {
  const { rows } = await pool.query<BillingAccount>(
    `${SELECT} where ${COLUMNS[key]} = $1`,
    [value],
  );
  return rows[0] ?? null;
}

export async function saveAccount(
  pool: pg.Pool,
  workspaceId: string,
  changes: Partial<Omit<BillingAccount, "workspaceId">>,
) {
  const entries = Object.entries(changes) as [keyof typeof COLUMNS, unknown][];
  const columns = entries.map(([key]) => COLUMNS[key]);
  await pool.query(
    `insert into billing.accounts (workspace_id, ${columns.join(", ")})
     values ($1, ${columns.map((_, index) => `$${index + 2}`).join(", ")})
     on conflict (workspace_id) do update set updated_at = now(), ${columns
       .map((column) => `${column} = excluded.${column}`)
       .join(", ")}`,
    [workspaceId, ...entries.map(([, value]) => value)],
  );
}
