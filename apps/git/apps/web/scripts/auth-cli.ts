// Config for `pnpm auth:generate` (the better-auth CLI). It shares the table-shaping options with auth.ts.
// The CLI runs under Node and only reads the options, so the adapter gets no real database.
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { authOptions } from "../src/features/accounts/server/auth-config";

export const auth = betterAuth({
  ...authOptions,
  database: drizzleAdapter({}, { provider: "sqlite" }),
});
