import pg from "pg";
import { keys } from "~/platform/encryption";
import { reseal } from "~/platform/reseal";

// Encrypts the pages and images from before, and seals them again after a key rotation.
// It can stop at any time and run again. Steps: docs/plans/encryption-at-rest.md.
async function encrypt() {
  if (!keys.write) {
    throw new Error(
      'NOTES_ENCRYPTION_KEYS has no key that writes. Remove "plain," and deploy Notes and Calendar first.',
    );
  }
  const pool = new pg.Pool({ connectionString: process.env.POSTGRES_URL });
  const left = await reseal(pool, keys);
  await pool.end();
  if (left > 0) throw new Error(`${left} rows are left. Run it again.`);
  console.info("Done.");
}

encrypt().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
