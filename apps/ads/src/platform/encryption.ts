import type { Pool } from "pg";
import {
  checkHeaders,
  HEADER_LENGTH,
  HEADER_PATTERN,
  keysFromEnv,
} from "@soroi/encryption";

export const keys = keysFromEnv(process.env, "ADS_ENCRYPTION_KEYS");

export async function checkKeys(pool: Pool) {
  const found = await pool.query<{ header: string }>(
    "select distinct left(refresh_token, $1) as header from ads.google_login where refresh_token ~ $2",
    [HEADER_LENGTH, HEADER_PATTERN],
  );
  checkHeaders(
    keys,
    found.rows.map((row) => row.header),
  );
}
