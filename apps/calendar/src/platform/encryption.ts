import type { Keys, Stored } from "@soroi/encryption";
import type { Pool } from "pg";
import {
  checkHeaders,
  HEADER_LENGTH,
  HEADER_PATTERN,
  keysFromEnv,
  openText,
  SealError,
} from "@soroi/encryption";

// Notes encrypts its pages. Calendar shows and adds tasks in the same table, so it has the same setting.
// Throws without a key in production. The steps: docs/plans/encryption-at-rest.md.
export const keys = keysFromEnv(process.env, "NOTES_ENCRYPTION_KEYS");

/** Throws when Notes used a key that is not in the setting. */
export async function checkKeys(pool: Pool, keys: Keys) {
  const found = await pool
    .query<{ header: string }>(
      "select distinct left(title, $1) as header from notes.page where title ~ $2",
      [HEADER_LENGTH, HEADER_PATTERN],
    )
    .catch(() => null);
  // Without Notes' table or grant Calendar works without tasks, so there is nothing to check.
  if (!found) return;
  checkHeaders(
    keys,
    found.rows.map((row) => row.header),
  );
}

/** The title of a task in a list. One damaged title does not hide the other tasks. */
export function openTaskTitle(row: { id: string; title: Stored<string> }) {
  try {
    const title = openText(keys, "notes.page.title", row.id, row.title);
    return title.trim() || "Untitled";
  } catch (error) {
    if (!(error instanceof SealError)) throw error;
    console.error(error.message);
    return "This page cannot be read";
  }
}
