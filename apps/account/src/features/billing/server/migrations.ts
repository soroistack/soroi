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
];

export function migrateBilling(pool: pg.Pool) {
  return migrateSchema(pool, "billing", migrations);
}
