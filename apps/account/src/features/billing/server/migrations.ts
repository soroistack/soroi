import type pg from "pg";
import type { Migration } from "~/platform/schema-migrations";
import { migrateSchema } from "~/platform/schema-migrations";

// What the Soroi apps charge, in schema "billing" of the identity database.
const migrations: Migration[] = [
  {
    id: 1,
    statements: [
      // The primary key makes a charge count once, however often the app reports it.
      // workspace_id has no foreign key: a charge must outlive a deleted workspace, for the books.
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
];

export function migrateBilling(pool: pg.Pool) {
  return migrateSchema(pool, "billing", migrations);
}
