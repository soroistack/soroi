// Runs one vulnerability scan now instead of waiting for the background job (every 30 minutes).
// The first scan reads about 30 days of CVEs and takes a few minutes. It sends no Telegram message.
// Run: pnpm vulnerabilities:scan
import { vulnerabilityScanJob } from "../../src/features/vulnerabilities/server/vulnerability-jobs";
import { pool } from "../../src/platform/db";

const started = Date.now();
try {
  await vulnerabilityScanJob.run();
  console.log(
    `Scan finished in ${Math.round((Date.now() - started) / 1000)} s.`,
  );
} finally {
  await pool.end();
}
