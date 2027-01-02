import type pg from "pg";
import type { Migration } from "~/platform/schema-migrations";
import { migrateSchema } from "~/platform/schema-migrations";

// Account's own tables for the Soroi MCP, in schema "mcp" of the identity database.
// The OAuth clients and tokens stay in "auth", where @soroi/auth makes them.
// Append only. Never edit a migration that has shipped; add a new one.
const migrations: Migration[] = [
  {
    id: 1,
    statements: [
      // One agent of one person, e.g. Claude Code on one computer. Its id is the agent's id in every app.
      `create table mcp.connections (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references auth.users(id) on delete cascade,
        client_id text not null,
        client_name text not null,
        created_at timestamptz not null default now(),
        last_used_at timestamptz,
        revoked_at timestamptz
      )`,
      `create unique index connections_active_idx on mcp.connections(user_id, client_id) where revoked_at is null`,
      // What every agent of the person may do per workspace and app. A missing row is the default access.
      `create table mcp.access (
        user_id uuid not null references auth.users(id) on delete cascade,
        workspace_id uuid not null references auth.workspaces(id) on delete cascade,
        app text not null,
        level text not null check (level in ('off', 'read', 'write')),
        updated_at timestamptz not null default now(),
        primary key (user_id, workspace_id, app)
      )`,
    ],
  },
  {
    id: 2,
    statements: [
      // A member's colour in one workspace (an id from memberColors in @soroi/suite), null for automatic.
      // It sits on auth.members because every app may already read that table.
      `alter table auth.members add column if not exists color text`,
    ],
  },
  {
    id: 3,
    statements: [
      // The one workspace the agent works in, picked on the consent page and changeable later.
      // Null for agents connected before the pick: they reach every workspace.
      `alter table mcp.connections add column workspace_id uuid references auth.workspaces(id) on delete cascade`,
      // The person's own name for the agent, e.g. "Claude Code work", to tell two Claude Code logins apart.
      `alter table mcp.connections add column label text`,
      // What one agent may do per workspace and app. A missing row is the default access.
      // Replaces mcp.access, where all agents of a person shared one setting.
      `create table mcp.connection_access (
        connection_id uuid not null references mcp.connections(id) on delete cascade,
        workspace_id uuid not null references auth.workspaces(id) on delete cascade,
        app text not null,
        level text not null check (level in ('off', 'read', 'write')),
        updated_at timestamptz not null default now(),
        primary key (connection_id, workspace_id, app)
      )`,
      `insert into mcp.connection_access (connection_id, workspace_id, app, level)
       select c.id, a.workspace_id, a.app, a.level
       from mcp.connections c join mcp.access a on a.user_id = c.user_id
       where c.revoked_at is null`,
      // A person with one workspace has nothing to pick, so their old agents get it now.
      `update mcp.connections c set workspace_id = m.workspace_id
       from auth.members m
       where m.user_id = c.user_id and c.revoked_at is null
         and (select count(*) from auth.members o where o.user_id = c.user_id) = 1`,
    ],
  },
  {
    id: 4,
    statements: [
      // The person's clock: '24h' or '12h', null for the default 24-hour. Every app may read it.
      `alter table auth.users add column if not exists time_format text check (time_format in ('24h', '12h'))`,
    ],
  },
  {
    id: 5,
    statements: [
      // A member's own name in one workspace, null for the account name. Every app may read it.
      `alter table auth.members add column if not exists name text`,
    ],
  },
  {
    id: 6,
    statements: [
      // App ids in the person's order, null or empty for no pins. Every app may read it.
      `alter table auth.users add column if not exists pinned_apps text[]`,
      // The answers to the sign-up question, empty when skipped, null when never asked. Only Account reads it.
      `alter table auth.users add column if not exists signup_uses text[]`,
    ],
  },
  {
    id: 7,
    statements: [
      // Monitor's app id was "errors". Without a row an agent gets the default access, so an agent
      // that is off or read-only would gain rights. The old rows stay for a rollback of Account.
      `insert into mcp.connection_access (connection_id, workspace_id, app, level, updated_at)
       select connection_id, workspace_id, 'monitor', level, updated_at
       from mcp.connection_access where app = 'errors'
       on conflict do nothing`,
      // Both ids stay next to each other: apps from before the rename know only "errors", and each app skips ids it does not know.
      `update auth.users set pinned_apps = (
         select array_agg(id order by position, id = 'errors')
         from unnest(pinned_apps) with ordinality as pins(app, position),
           unnest(case when app = 'errors' then array['monitor', 'errors'] else array[app] end) as id
       )
       where 'errors' = any(pinned_apps) and not 'monitor' = any(pinned_apps)`,
    ],
  },
  {
    id: 8,
    statements: [
      `alter table auth.users add column if not exists opened_apps text[]`,
    ],
  },
  {
    id: 9,
    statements: [
      `create table mcp.access_notices (
        id uuid primary key default gen_random_uuid(),
        user_id uuid not null references auth.users(id) on delete cascade,
        kind text not null check (kind in ('agent', 'app', 'git_token', 'ssh_key', 'runner')),
        name text not null,
        created_at timestamptz not null default now()
      )`,
      `create function auth.queue_access_notice(user_id uuid, kind text, name text) returns void
       language sql security definer set search_path = pg_catalog, pg_temp as
       'insert into mcp.access_notices (user_id, kind, name) values ($1, $2, left($3, 80))'`,
      `revoke all on function auth.queue_access_notice(uuid, text, text) from public`,
      `create function mcp.notice_api_token() returns trigger
       language plpgsql security definer set search_path = pg_catalog, pg_temp as
       'begin
          insert into mcp.access_notices (user_id, kind, name) values (new.user_id, ''app'', left(new.name, 80));
          return null;
        end'`,
      `revoke all on function mcp.notice_api_token() from public`,
      `create trigger notice_api_token after insert on auth.api_tokens
       for each row execute function mcp.notice_api_token()`,
    ],
  },
];

export function migrateMcp(pool: pg.Pool) {
  return migrateSchema(pool, "mcp", migrations);
}
