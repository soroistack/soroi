import pg from "pg";
import { env } from "~/platform/env";

// The identity database. @soroi/auth owns its "auth" schema; other suite apps read it too.
export const pool = new pg.Pool({
  connectionString: env.POSTGRES_URL,
  options: "-c timezone=UTC",
  max: 10,
});
