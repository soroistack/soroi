import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "~/platform/env";
import { schema } from "~/platform/schema";

// UTC sessions make day buckets and now() defaults agree with JavaScript dates.
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  options: "-c timezone=UTC",
});

export const db = drizzle({ client: pool, schema, casing: "snake_case" });

export type Db = typeof db;
