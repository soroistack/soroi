import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "~/platform/env";
import { schema } from "~/platform/schema";

// UTC sessions make Postgres now() defaults agree with the timestamps set in JavaScript.
export const pool = new pg.Pool({
  connectionString: env.POSTGRES_URL,
  options: "-c timezone=UTC",
  max: 10,
});

export const db = drizzle({ client: pool, schema, casing: "snake_case" });

export type Db = typeof db;
export type DbOrTx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];
