import type { Keys, Stored } from "@soroi/encryption";
import type { Pool } from "pg";
import {
  HEADER_LENGTH,
  HEADER_PATTERN,
  openBytes,
  openText,
  sealBytes,
  sealText,
} from "@soroi/encryption";
import { blobStore, FILE_COLUMN } from "~/features/storage/server/blob-store";
import { SEALED } from "~/platform/encryption";

const PER_STEP = 100;
const FIRST_ID = "00000000-0000-0000-0000-000000000000";

// The values that the first key of the setting did not seal. "plain" wants the opposite.
const waiting = (keys: Keys, column: string) =>
  keys.write
    ? `(${column} is not null and ${column} <> '' and left(${column}, ${HEADER_LENGTH}) <> '${keys.write.header}')`
    : `${column} ~ '${HEADER_PATTERN}'`;

async function resealTable(
  pool: Pool,
  keys: Keys,
  table: string,
  columns: readonly string[],
) {
  const any = columns.map((column) => waiting(keys, column)).join(" or ");
  let after = FIRST_ID;
  for (;;) {
    const { rows } = await pool.query<
      { id: string } & Record<string, Stored<string> | null>
    >(
      `select id, ${columns.join(", ")} from mail.${table} where id > $1 and (${any}) order by id limit ${PER_STEP}`,
      [after],
    );
    for (const row of rows) {
      const before = columns.map((column) => row[column] ?? null);
      const next = columns.map((column) => {
        const value = row[column];
        if (!value) return value ?? null;
        const name = `mail.${table}.${column}`;
        return sealText(
          keys,
          name,
          row.id,
          openText(keys, name, row.id, value),
        );
      });
      // Only when nothing changed since the read, so an edit in between is not lost. It is done next time.
      await pool.query(
        `update mail.${table} set ${columns.map((column, index) => `${column} = $${index + 2}`).join(", ")}
         where id = $1 and ${columns.map((column, index) => `${column} is not distinct from $${index + 2 + columns.length}`).join(" and ")}`,
        [row.id, ...next, ...before],
      );
    }
    const last = rows.at(-1);
    if (!last) break;
    after = last.id;
  }
  const { rows } = await pool.query<{ n: number }>(
    `select count(*)::int as n from mail.${table} where ${any}`,
  );
  return rows[0]!.n;
}

async function resealFile(keys: Keys, key: string) {
  const bytes = await blobStore().get(key);
  if (!bytes) return;
  const header = bytes.toString("latin1", 0, HEADER_LENGTH);
  if (
    keys.write
      ? header === keys.write.header
      : !new RegExp(HEADER_PATTERN).test(header)
  )
    return;
  const plain = openBytes(
    keys,
    FILE_COLUMN,
    key,
    bytes as unknown as Stored<Buffer>,
  );
  await blobStore().put(
    key,
    sealBytes(keys, FILE_COLUMN, key, plain) as unknown as Buffer,
  );
}

/**
 * Seals every value and file again with the first key of the setting. It skips what is ready, so it can
 * stop at any time and run again. Returns how many rows are left.
 */
export async function reseal(pool: Pool, keys: Keys) {
  let left = 0;
  for (const [table, columns] of Object.entries(SEALED))
    left += await resealTable(pool, keys, table, columns);
  const { rows } = await pool.query<{ key: string }>(`
    select mailbox_id || '/' || id as key from mail.message
    union all
    select mailbox_id || '/draft/' || draft_file.id from mail.draft_file join mail.draft on draft.id = draft_id
    union all
    select mailbox_id || '/import/' || id || '/' || part from mail.import, generate_series(0, parts) as part
      where state in ('uploading', 'running')`);
  for (const { key } of rows) await resealFile(keys, key);
  return left;
}
