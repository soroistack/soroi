import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/node-postgres";

import { authOptions } from "../src/features/accounts/server/auth-config";

// Used only by `pnpm auth:generate` to write auth-schema.ts. The runtime config is in features/accounts/server/auth.ts.
export const auth = betterAuth({
  ...authOptions,
  database: drizzleAdapter(drizzle({ connection: "postgres://unused" }), {
    provider: "pg",
  }),
});
