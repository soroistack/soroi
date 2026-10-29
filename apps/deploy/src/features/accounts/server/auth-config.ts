import type { BetterAuthOptions } from "better-auth";

// Options shared by the runtime auth and the schema-generation CLI. Keep both in step.
export const authOptions = {
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 10,
  },
  user: {
    additionalFields: {},
  },
} satisfies Partial<BetterAuthOptions>;
