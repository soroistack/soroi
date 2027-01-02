import type { Db } from "./db.js";
import { oauthServerTables } from "./modules/oauth-server.js";

type Migration = { id: number; statements: (s: string) => string[] };

// Append only. Never edit a migration that has shipped; add a new one.
const migrations: Migration[] = [
  {
    id: 1,
    statements: (s) => [
      `create table ${s}.users (
        id uuid primary key default gen_random_uuid(),
        email text not null unique,
        email_verified_at timestamptz,
        name text,
        image text,
        password_hash text,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )`,
      `create table ${s}.accounts (
        provider text not null,
        provider_user_id text not null,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        email text,
        created_at timestamptz not null default now(),
        primary key (provider, provider_user_id)
      )`,
      `create index accounts_user_id_idx on ${s}.accounts(user_id)`,
      `create table ${s}.workspaces (
        id uuid primary key default gen_random_uuid(),
        name text not null,
        created_at timestamptz not null default now()
      )`,
      `create table ${s}.members (
        workspace_id uuid not null references ${s}.workspaces(id) on delete cascade,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        role text not null,
        created_at timestamptz not null default now(),
        primary key (workspace_id, user_id)
      )`,
      `create index members_user_id_idx on ${s}.members(user_id)`,
      `create table ${s}.invites (
        id text primary key,
        workspace_id uuid not null references ${s}.workspaces(id) on delete cascade,
        email text not null,
        role text not null,
        invited_by uuid references ${s}.users(id) on delete set null,
        expires_at timestamptz not null,
        created_at timestamptz not null default now(),
        unique (workspace_id, email)
      )`,
      `create table ${s}.sessions (
        id text primary key,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        method text not null,
        workspace_id uuid references ${s}.workspaces(id) on delete set null,
        ip text,
        user_agent text,
        created_at timestamptz not null default now(),
        last_seen_at timestamptz not null default now(),
        reauth_at timestamptz not null default now(),
        expires_at timestamptz not null
      )`,
      `create index sessions_user_id_idx on ${s}.sessions(user_id)`,
      `create table ${s}.email_tokens (
        id text primary key,
        kind text not null,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        email text not null,
        browser text,
        expires_at timestamptz not null,
        created_at timestamptz not null default now()
      )`,
      `create index email_tokens_user_id_idx on ${s}.email_tokens(user_id)`,
      `create table ${s}.challenges (
        id text primary key,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        method text not null,
        next text,
        attempts int not null default 0,
        expires_at timestamptz not null
      )`,
      `create table ${s}.rate_limits (
        key text primary key,
        window_start timestamptz not null,
        count int not null
      )`,
      `create table ${s}.two_factor (
        user_id uuid primary key references ${s}.users(id) on delete cascade,
        secret text not null,
        last_counter bigint not null default 0,
        enabled_at timestamptz,
        created_at timestamptz not null default now()
      )`,
      `create table ${s}.recovery_codes (
        id text primary key,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        used_at timestamptz
      )`,
      `create index recovery_codes_user_id_idx on ${s}.recovery_codes(user_id)`,
      `create table ${s}.api_tokens (
        id text primary key,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        workspace_id uuid references ${s}.workspaces(id) on delete cascade,
        name text not null,
        prefix text not null,
        scopes text not null default '',
        created_at timestamptz not null default now(),
        last_used_at timestamptz,
        expires_at timestamptz
      )`,
      `create index api_tokens_user_id_idx on ${s}.api_tokens(user_id)`,
    ],
  },
  {
    id: 2,
    statements: (s) => [
      `alter table ${s}.sessions add column provider_email text`,
      `alter table ${s}.challenges add column provider_email text`,
    ],
  },
  { id: 3, statements: oauthServerTables },
  {
    // Apps that share the users table can tell who has a password without access to the hashes.
    id: 4,
    statements: (s) => [
      `alter table ${s}.users add column has_password boolean not null generated always as (password_hash is not null) stored`,
    ],
  },
  {
    // More confirmed e-mails of a user. The main one stays in users.email and is never repeated here.
    // members.email is the one the member picked for a workspace, null for the main one.
    id: 5,
    statements: (s) => [
      `create table ${s}.user_emails (
        email text primary key,
        user_id uuid not null references ${s}.users(id) on delete cascade,
        verified_at timestamptz not null default now()
      )`,
      `create index user_emails_user_id_idx on ${s}.user_emails(user_id)`,
      `alter table ${s}.members add column email text`,
    ],
  },
  {
    id: 6,
    statements: (s) => [`alter table ${s}.two_factor add column next_secret text`],
  },
];

export const latestMigration = migrations.at(-1)!.id;

export async function appliedMigration(db: Db, s: string): Promise<number> {
  const [row] = await db.query<{ exists: boolean }>(
    "select to_regclass($1) is not null as exists",
    [`${s}.migrations`],
  );
  if (!row?.exists) return 0;
  const [last] = await db.query<{ id: number | null }>(`select max(id)::int as id from ${s}.migrations`);
  return last?.id ?? 0;
}

/** Applies pending migrations in one transaction. The advisory lock lets several app instances start at once. */
export async function migrate(db: Db, s: string): Promise<number[]> {
  return db.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(hashtext($1))", [`soroi-auth:${s}`]);
    await tx.query(`create schema if not exists ${s}`);
    await tx.query(
      `create table if not exists ${s}.migrations (id int primary key, applied_at timestamptz not null default now())`,
    );
    const done = new Set((await tx.query<{ id: number }>(`select id from ${s}.migrations`)).map((r) => Number(r.id)));
    const applied: number[] = [];
    for (const migration of migrations) {
      if (done.has(migration.id)) continue;
      for (const statement of migration.statements(s)) await tx.query(statement);
      await tx.query(`insert into ${s}.migrations (id) values ($1)`, [migration.id]);
      applied.push(migration.id);
    }
    return applied;
  });
}
