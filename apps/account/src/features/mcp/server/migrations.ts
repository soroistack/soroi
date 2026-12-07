import type pg from "pg";

// Account's own tables for the Soroi MCP, in schema "mcp" of the identity database.
// The OAuth clients and tokens stay in "auth", where @soroi/auth makes them.
// Append only. Never edit a migration that has shipped; add a new one.
const migrations: { id: number; statements: string[] }[] = [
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
];

export async function migrateMcp(pool: pg.Pool) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("create schema if not exists mcp");
    await client.query(
      "create table if not exists mcp.migrations (id integer primary key, applied_at timestamptz not null default now())",
    );
    // Two deploys that start at once must not run a migration twice.
    await client.query("lock table mcp.migrations in exclusive mode");
    const { rows } = await client.query<{ id: number }>(
      "select coalesce(max(id), 0) as id from mcp.migrations",
    );
    const applied = rows[0]?.id ?? 0;
    for (const migration of migrations.filter((m) => m.id > applied)) {
      for (const statement of migration.statements)
        await client.query(statement);
      await client.query("insert into mcp.migrations (id) values ($1)", [
        migration.id,
      ]);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
