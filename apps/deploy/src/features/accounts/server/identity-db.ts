import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

function connect(connectionString: string) {
  // The pool connects on first query, so Deploy starts and /api/health answers while it is down.
  const pool = new pg.Pool({
    connectionString,
    options: "-c timezone=UTC",
    max: 5,
  });
  // An idle client that loses its connection must not crash the process.
  pool.on("error", (error) => {
    console.error("Identity database connection failed.", error.message);
  });
  return { pool, db: drizzle({ client: pool, casing: "snake_case" }) };
}

let connection: Promise<ReturnType<typeof connect>> | null = null;

// Soroi Account's database. Deploy reads people, workspaces and members there; its own data
// stays in POSTGRES_URL. env loads lazily: the operations registry imports this module.
export function identityConnection() {
  connection ??= import("~/platform/env").then(({ env }) =>
    connect(env.IDENTITY_DATABASE_URL || env.POSTGRES_URL),
  );
  return connection;
}

// Points Deploy at a given identity database, for scripts with a --identity flag and db tests.
export function useIdentityDatabase(connectionString: string) {
  connection = Promise.resolve(connect(connectionString));
  return connection;
}

export async function identityDb() {
  return (await identityConnection()).db;
}

// Ends the pool, for scripts and tests. The next call opens a new one.
export async function closeIdentityConnection() {
  const current = connection;
  connection = null;
  if (current) await (await current).pool.end();
}
