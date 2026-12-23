import { pool } from "~/platform/db";
import { keys } from "~/platform/encryption";
import { reseal } from "~/platform/reseal";

// For a change of the key: seals everything again with the first key of MAIL_ENCRYPTION_KEYS.
// It can stop at any time and run again. Steps: docs/plans/encryption-at-rest.md.
reseal(pool, keys)
  .then(async (left) => {
    await pool.end();
    if (left > 0) throw new Error(`${left} rows are left. Run it again.`);
    console.info("Done.");
  })
  .catch((error: Error) => {
    console.error(error.message);
    process.exit(1);
  });
