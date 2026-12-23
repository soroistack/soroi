import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as incidents from "~/features/incidents/server/schema";
import * as monitors from "~/features/monitors/server/schema";
import * as pages from "~/features/pages/server/schema";
import { env } from "~/platform/env";

// The suite's shared Postgres. It holds Soroi Account's "auth" schema and the uptime tables in
// the "status" schema. Errors, issues and events stay in the SQLite file (`db.ts`).
// UTC sessions make Postgres now() defaults agree with the timestamps set in JavaScript.
export const pool = new pg.Pool({
  connectionString: env.POSTGRES_URL,
  options: "-c timezone=UTC",
  max: 10,
});

export const statusDb = drizzle({
  client: pool,
  schema: { ...monitors, ...incidents, ...pages },
  casing: "snake_case",
});

export type StatusDb = typeof statusDb;
export type StatusDbOrTx =
  | StatusDb
  | Parameters<Parameters<StatusDb["transaction"]>[0]>[0];
