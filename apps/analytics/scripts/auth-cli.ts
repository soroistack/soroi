// Config for `pnpm auth:generate` (the better-auth CLI). The CLI only reads the options.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { authOptions } from "../src/features/accounts/server/auth-config";

export const auth = betterAuth({
  ...authOptions,
  database: drizzleAdapter({}, { provider: "pg" }),
});
