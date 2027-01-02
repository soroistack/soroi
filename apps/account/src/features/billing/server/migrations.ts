import type pg from "pg";
import type { Migration } from "~/platform/schema-migrations";
import { migrateSchema } from "~/platform/schema-migrations";

const migrations: Migration[] = [
  {
    id: 1,
    statements: [
      `create table billing.charges (
        app text not null,
        charge_key text not null,
        workspace_id uuid not null,
        month text not null,
        lines jsonb not null,
        net_cents integer not null check (net_cents > 0),
        created_at timestamptz not null default now(),
        primary key (app, charge_key)
      )`,
      `create index charges_workspace_month_idx on billing.charges(workspace_id, month)`,
    ],
  },
  {
    id: 2,
    statements: [
      `create table billing.accounts (
        workspace_id uuid primary key,
        stripe_customer_id text unique,
        stripe_payment_method_id text unique,
        card_status text not null default 'none' check (card_status in ('none', 'active', 'failed')),
        card_brand text,
        card_last4 text,
        company_name text,
        vat_id text,
        vat_id_status text check (vat_id_status in ('pending', 'verified', 'unverified', 'unavailable')),
        past_due_since timestamptz,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`,
      `create table billing.invoices (
        id uuid primary key default gen_random_uuid(),
        workspace_id uuid not null,
        month text,
        app text,
        purchase_key text,
        description text,
        status text not null default 'draft' check (status in ('draft', 'open', 'paid', 'failed', 'void', 'refunded')),
        net_cents integer not null check (net_cents > 0),
        stripe_invoice_id text unique,
        credit_note_id text,
        document jsonb,
        paid_at timestamptz,
        created_at timestamptz not null default now(),
        check ((month is null) = (purchase_key is not null)),
        check ((app is null) = (purchase_key is null))
      )`,
      `create unique index invoices_workspace_month_idx on billing.invoices(workspace_id, month)`,
      `create unique index invoices_purchase_idx on billing.invoices(app, purchase_key) where status <> 'void'`,
      `alter table billing.charges add column invoice_id uuid references billing.invoices(id)`,
      `create index charges_invoice_idx on billing.charges(invoice_id)`,
    ],
  },
];

export function migrateBilling(pool: pg.Pool) {
  return migrateSchema(pool, "billing", migrations);
}
