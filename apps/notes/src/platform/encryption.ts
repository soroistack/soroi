import type { Keys } from "@soroi/encryption";
import type { Pool } from "pg";
import { checkHeaders, HEADER_LENGTH, keysFromEnv } from "@soroi/encryption";

// Encryption at rest. Throws without a key in production, so nothing starts that would store plain text.
// The setting, the rotation and the undo: docs/plans/encryption-at-rest.md.
export const keys = keysFromEnv(process.env, "NOTES_ENCRYPTION_KEYS");

/** Throws when the database holds values that no key in the setting opens. */
export async function checkKeys(pool: Pool, keys: Keys) {
  const found = await pool.query<{ header: string }>(
    `select left(title, $1) as header from notes.page where title like 'enc:v1:%'
     union select left(excerpt, $1) from notes.page where excerpt like 'enc:v1:%'
     union select encode(substring(bytes from 1 for $1), 'escape') from notes.file
       where substring(bytes from 1 for 7) = 'enc:v1:'::bytea`,
    [HEADER_LENGTH],
  );
  checkHeaders(
    keys,
    found.rows.map((row) => row.header),
  );
}
