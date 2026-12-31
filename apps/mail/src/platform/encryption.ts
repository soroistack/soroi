import type { Keys } from "@soroi/encryption";
import type { Pool } from "pg";
import {
  checkHeaders,
  HEADER_LENGTH,
  HEADER_PATTERN,
  keysFromEnv,
} from "@soroi/encryption";

export const keys = keysFromEnv(process.env, "MAIL_ENCRYPTION_KEYS");

export const SEALED = {
  mailbox: ["address", "lookup_key", "google", "forwarding"],
  thread: ["head"],
  message: ["head", "text", "html", "files"],
  label: ["name"],
  draft: ["content"],
  draft_file: ["head"],
  import: ["name"],
} as const;

export async function checkKeys(pool: Pool, keys: Keys) {
  const columns = Object.entries(SEALED).flatMap(([table, names]) =>
    names.map((name) => `select ${name} as value from mail.${table}`),
  );
  const found = await pool.query<{ header: string }>(
    `select distinct left(value, $1) as header from (${columns.join(" union all ")}) as stored
     where value ~ $2`,
    [HEADER_LENGTH, HEADER_PATTERN],
  );
  checkHeaders(
    keys,
    found.rows.map((row) => row.header),
  );
}
