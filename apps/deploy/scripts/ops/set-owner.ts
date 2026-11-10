// Creates Orbit's owner account, or sets a new password for it. Sign-up is off, so this is the way in.
// Run: pnpm owner:set you@example.com "Your Name"
// The password comes from OWNER_PASSWORD, or the script asks for it.
import { hashPassword } from "better-auth/crypto";

import { setOwnerAccount } from "../../src/features/accounts/server/owner-account";
import { db, pool } from "../../src/platform/db";
import { readSecret } from "./read-secret";

const [email, name = "Owner"] = process.argv.slice(2);
if (!email?.includes("@")) {
  console.error('Usage: pnpm owner:set you@example.com "Your Name"');
  process.exit(1);
}

try {
  const password = await readSecret("OWNER_PASSWORD", "Password: ");
  const result = await setOwnerAccount(
    db,
    { email, name, password },
    hashPassword,
  );
  if (!result.ok) {
    console.error("The password needs at least 10 characters.");
    process.exitCode = 1;
  } else {
    console.log(
      result.created
        ? `Created ${email} with its workspace. Sign in at /sign-in.`
        : `Set a new password for ${email}.`,
    );
  }
} finally {
  await pool.end();
}
