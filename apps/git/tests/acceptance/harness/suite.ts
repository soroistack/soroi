import { randomBytes } from "node:crypto";
import { createAuth, password, pg as pgAdapter } from "@soroi/auth";
import pg from "pg";

// Suite mode: the hosted Soroi Git, where Soroi Account signs people in and Soroi workspaces own
// the repositories. The identity tables live in a Postgres test database, migrated by @soroi/auth.
// SOROI_TEST_AUTH_DATABASE_URL picks it; without it the files use soroi_git_test on the local
// Postgres, and skip when that server does not answer.

export const authDbUrl = process.env.SOROI_TEST_AUTH_DATABASE_URL ?? "postgres://localhost:5432/soroi_git_test";
// @soroi/auth wants the cookie domain to contain the host of the server's URL.
export const suiteDomain = "localhost";

// Creates the test database when it is missing. False when no Postgres answers.
export async function suiteDatabaseReady(what: string): Promise<boolean> {
  const url = new URL(authDbUrl);
  const name = url.pathname.slice(1);
  url.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: url.toString() });
  try {
    await admin.connect();
  } catch (err) {
    console.warn(`${what} tests skipped: no Postgres at ${url.host} (${String(err)})`);
    return false;
  }
  try {
    const found = await admin.query("select 1 from pg_database where datname = $1", [name]);
    if (found.rowCount === 0) await admin.query(`create database "${name}"`);
  } finally {
    await admin.end();
  }
  return true;
}

// The identity side of Soroi Account: people, sessions and workspaces.
export function suiteIdentity() {
  const pool = new pg.Pool({ connectionString: authDbUrl, max: 3 });
  const auth = createAuth({
    url: "http://127.0.0.1",
    secret: randomBytes(32).toString("base64url"),
    db: pgAdapter(pool),
    methods: [password()],
    cookie: { name: "soroi" },
    workspaces: { roles: ["owner", "admin", "member"] },
    migrate: "manual",
  });
  return { pool, auth };
}

// The env that turns suite mode on. SOROI_AUTH_SECRET is the suite's shared secret: Account signs MCP relay tokens with it.
export function suiteEnv() {
  return {
    SOROI_AUTH_DATABASE_URL: authDbUrl,
    SOROI_AUTH_SECRET: randomBytes(32).toString("base64url"),
    SOROI_DOMAIN: suiteDomain,
  };
}
