import type pg from "pg";
import type { Migration } from "~/platform/schema-migrations";
import { migrateSchema } from "~/platform/schema-migrations";

// Soroi project keys, in schema "keys" of the identity database. Deploy's SDK keys page makes and
// revokes them. Monitor, Analytics and Issues read project_keys to check the keys that the SDK sends.
// See @soroi/suite/project-keys.
const migrations: Migration[] = [
  {
    id: 1,
    statements: [
      // One project of a workspace, e.g. one website. The secret key is shown once and kept as a SHA-256 hash.
      `create table keys.project_keys (
        id uuid primary key default gen_random_uuid(),
        workspace_id uuid not null references auth.workspaces(id) on delete cascade,
        name text not null,
        public_key text not null unique,
        secret_hash text not null unique,
        secret_hint text not null,
        products text[] not null,
        created_by uuid references auth.users(id) on delete set null,
        created_at timestamptz not null default now(),
        last_used_at timestamptz,
        revoked_at timestamptz
      )`,
      `create index project_keys_workspace_idx on keys.project_keys(workspace_id)`,
      // One row per e-mail sent with a key. The daily limit counts them.
      `create table keys.email_sends (
        key_id uuid not null references keys.project_keys(id) on delete cascade,
        recipients integer not null,
        sent_at timestamptz not null default now()
      )`,
      `create index email_sends_key_idx on keys.email_sends(key_id, sent_at)`,
    ],
  },
  {
    id: 2,
    statements: [
      `alter table keys.email_sends add column id uuid not null default gen_random_uuid()`,
    ],
  },
];

export function migrateKeys(pool: pg.Pool) {
  return migrateSchema(pool, "keys", migrations);
}
