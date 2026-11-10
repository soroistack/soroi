// Re-encrypts all stored secrets with the first key in ENCRYPTION_KEYS.
// Rotation: put the new key first in ENCRYPTION_KEYS, restart Dokkr, run this, then remove the old key.
// Run: pnpm secrets:reencrypt
import { pool, db } from "../../src/platform/db";
import { reencryptSecrets } from "../../src/platform/reencrypt-secrets";
import { schema } from "../../src/platform/schema";
import { secrets } from "../../src/platform/secrets";

try {
  if (secrets.retiredVersions.length === 0) {
    console.log("ENCRYPTION_KEYS has one key. Nothing to re-encrypt.");
  } else {
    const report = await reencryptSecrets(db, schema, secrets);
    for (const entry of report) {
      console.log(`${entry.table}.${entry.column}: ${entry.rows} re-encrypted`);
    }
    console.log(
      `Done. Run it once more to catch values that changed during the run, then remove ${secrets.retiredVersions.join(", ")} from ENCRYPTION_KEYS.`,
    );
  }
} finally {
  await pool.end();
}
