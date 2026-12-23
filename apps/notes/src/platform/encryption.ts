import type { Keys } from "@soroi/encryption";
import type { Pool } from "pg";
import {
  checkHeaders,
  HEADER_LENGTH,
  HEADER_PATTERN,
  keysFromEnv,
} from "@soroi/encryption";

// Encryption at rest. Throws without a key in production, so nothing starts that would store plain text.
// The setting, the rotation and the undo: docs/plans/encryption-at-rest.md.
export const keys = keysFromEnv(process.env, "NOTES_ENCRYPTION_KEYS");

/** Throws when the database holds values that no key in the setting opens. */
export async function checkKeys(pool: Pool, keys: Keys) {
  // A page without text, like one with only an image, has no excerpt. There the doc shows the key.
  const found = await pool.query<{ header: string }>(
    `select distinct left(value, $1) as header from (
       select title as value from notes.page
       union all select excerpt from notes.page
       union all select doc #>> '{}' from notes.page
         where text = '' and jsonb_typeof(doc) = 'string'
       union all select encode(substring(bytes from 1 for $1), 'escape') from notes.file
     ) as stored
     where value ~ $2`,
    [HEADER_LENGTH, HEADER_PATTERN],
  );
  checkHeaders(
    keys,
    found.rows.map((row) => row.header),
  );
}
