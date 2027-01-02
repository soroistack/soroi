import type pg from "pg";
import { accountDatabaseRole, suiteApps } from "@soroi/suite/apps";

// Rights of the other Soroi apps in Account's database. Soroi Deploy makes each app's role,
// its password and its CONNECT (and CREATE for tenants) with share_app_database. Account owns
// the "auth" tables, so Account grants here what the roles may read. It runs on every release,
// so a new app gets its rights when Account is deployed again.
// Apps see who is signed in. They never see password hashes, second factors or e-mail links.
const READ_AUTH = [
  "grant usage on schema auth to {role}",
  "grant select (id, email, email_verified_at, name, image, has_password, created_at, time_format, pinned_apps, opened_apps) on auth.users to {role}",
  "grant update (opened_apps) on auth.users to {role}",
  "grant select on auth.workspaces, auth.members to {role}",
  // Apps read and renew sessions, switch the workspace and sign out. They cannot make a session.
  "grant select, delete on auth.sessions to {role}",
  "grant update (expires_at, last_seen_at, workspace_id) on auth.sessions to {role}",
];

// Tenants keep their migration journals in the shared "drizzle" schema, one table each.
const TENANT = ["grant usage, create on schema drizzle to {role}"];

// APIs, Calendar, Chat, Docs, Files, Notes, PDF, Photos, Posts, Secrets, Sheets, Split and Time make API tokens for their desktop and phone apps and read them on each call.
// Each app's token prefix keeps its tokens out of the other apps.
const API_TOKENS = [
  "grant select, insert, delete on auth.api_tokens to {role}",
  "grant update (last_used_at) on auth.api_tokens to {role}",
  "grant select, insert, update, delete on auth.rate_limits to {role}",
];

// Monitor, Analytics and Issues check Soroi project keys from the SDK. They see the secret key's hash only.
// The update reads last_used_at in its WHERE, so select needs that column too.
const PROJECT_KEYS = [
  "grant usage on schema keys to {role}",
  "grant select (id, workspace_id, name, public_key, secret_hash, products, created_by, revoked_at, last_used_at) on keys.project_keys to {role}",
  "grant update (last_used_at) on keys.project_keys to {role}",
];

// Deploy shows the SDK keys page: it makes and revokes keys. Account keeps the migrations and the e-mail sends.
const MANAGE_PROJECT_KEYS = [
  "grant usage on schema keys to {role}",
  "grant select, insert on keys.project_keys to {role}",
  "grant update (revoked_at, last_used_at) on keys.project_keys to {role}",
];

const READ_BILLING = [
  "grant usage on schema billing to {role}",
  "grant select (workspace_id, card_status, past_due_since) on billing.accounts to {role}",
  "grant select (workspace_id, month, app, status, net_cents, paid_at) on billing.invoices to {role}",
];

// Chat, Notes and Split keep invites by e-mail, and match them with every confirmed e-mail of the person.
const EXTRA_EMAILS = ["grant select on auth.user_emails to {role}"];

const ACCESS_NOTICES = [
  "grant execute on function auth.queue_access_notice(uuid, text, text) to {role}",
];

const EXTRA: Partial<Record<string, string[]>> = {
  // Deleting a workspace deletes its secrets.
  secrets: [
    ...API_TOKENS,
    "grant references (id) on auth.workspaces to {role}",
  ],
  git: ACCESS_NOTICES,
  apis: API_TOKENS,
  calendar: API_TOKENS,
  chat: [...API_TOKENS, ...EXTRA_EMAILS],
  docs: API_TOKENS,
  pdf: API_TOKENS,
  posts: API_TOKENS,
  sheets: API_TOKENS,
  files: API_TOKENS,
  notes: [...API_TOKENS, ...EXTRA_EMAILS],
  photos: API_TOKENS,
  split: [...API_TOKENS, ...EXTRA_EMAILS],
  time: API_TOKENS,
  monitor: PROJECT_KEYS,
  analytics: PROJECT_KEYS,
  issues: PROJECT_KEYS,
  deploy: [...MANAGE_PROJECT_KEYS, ...READ_BILLING],
};

export async function grantAppAccess(pool: pg.Pool) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("create schema if not exists drizzle");
    const drizzleOwned = await client.query<{ owned: boolean }>(
      "select n.nspowner = (select oid from pg_roles where rolname = current_user) as owned from pg_namespace n where n.nspname = 'drizzle'",
    );
    const apps = suiteApps.filter((app) => app.accountDatabase);
    const existing = await client.query<{ rolname: string }>(
      "select rolname from pg_roles where rolname = any($1)",
      [apps.map((app) => accountDatabaseRole(app.id))],
    );
    const roles = new Set(existing.rows.map((row) => row.rolname));
    const granted: string[] = [];
    for (const app of apps) {
      const role = accountDatabaseRole(app.id);
      if (!roles.has(role)) continue;
      const statements = [...READ_AUTH, ...(EXTRA[app.id] ?? [])];
      if (app.accountDatabase === "tenant") {
        if (drizzleOwned.rows[0]?.owned) statements.push(...TENANT);
        else
          console.warn(
            `Schema "drizzle" belongs to another role, so ${role} gets no rights there. Run ops/launch/roles.sql once.`,
          );
      }
      for (const statement of statements) {
        await client.query(
          statement.replaceAll("{role}", client.escapeIdentifier(role)),
        );
      }
      granted.push(role);
    }
    await client.query("commit");
    console.info(
      granted.length
        ? `Granted app access to ${granted.join(", ")}.`
        : "No app roles yet.",
    );
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}
