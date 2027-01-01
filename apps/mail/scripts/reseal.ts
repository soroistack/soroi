import { pool } from "~/platform/db";
import { keys } from "~/platform/encryption";
import { reseal } from "~/platform/reseal";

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
