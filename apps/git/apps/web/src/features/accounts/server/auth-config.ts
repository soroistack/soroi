import type { BetterAuthOptions } from "better-auth";
import { username } from "better-auth/plugins/username";
import {
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  validUsername,
} from "~/features/accounts/accounts";

// Options that shape the tables. auth.ts adds the runtime parts.
export const authOptions = {
  emailAndPassword: {
    enabled: true,
    // The CLI makes accounts too. The browser sign-up logs in on its own afterwards.
    autoSignIn: false,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    password: {
      // argon2id from Bun. Stronger than the Go server's bcrypt cost 10, and it still verifies bcrypt hashes.
      hash: (password: string) =>
        Bun.password.hash(password, { algorithm: "argon2id" }),
      verify: ({ hash, password }: { hash: string; password: string }) =>
        Bun.password.verify(password, hash),
    },
  },
  user: {
    additionalFields: {
      isAdmin: { type: "boolean", defaultValue: false, input: false },
      theme: { type: "string", defaultValue: "system", input: false },
    },
  },
  plugins: [
    username({
      minUsernameLength: 1,
      maxUsernameLength: USERNAME_MAX_LENGTH,
      usernameValidator: validUsername,
    }),
  ],
} satisfies Partial<BetterAuthOptions>;
