import type { BetterAuthOptions } from "better-auth";
import { PASSWORD_MIN_LENGTH } from "~/features/accounts/accounts";

// Options that shape the tables. auth.ts adds the runtime parts.
export const authOptions = {
  emailAndPassword: {
    enabled: true,
    autoSignIn: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
  },
} satisfies Partial<BetterAuthOptions>;
