import pg from "pg";
import { keys } from "~/platform/encryption";
import { reseal } from "~/platform/reseal";

// The undo of encrypt.ts: turns every page and image back into plain text.
// It can stop at any time and run again. Steps: docs/plans/encryption-at-rest.md.
async function decrypt() {
  if (keys.write || keys.read.size === 0) {
    throw new Error(
      'Set NOTES_ENCRYPTION_KEYS to "plain,<key>" and deploy Notes and Calendar first. Else the apps go on encrypting.',
    );
  }
  const pool = new pg.Pool({ connectionString: process.env.POSTGRES_URL });
  const left = await reseal(pool, keys);
  await pool.end();
  if (left > 0) throw new Error(`${left} rows are left. Run it again.`);
  console.info("Done.");
}

decrypt().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
