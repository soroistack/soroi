import type { Keys, Stored } from "@soroi/encryption";
import type { Pool, PoolClient } from "pg";
import type { DocNode } from "~/features/pages/doc";
import {
  HEADER_PATTERN,
  openBytes,
  sealBytes,
  SealError,
} from "@soroi/encryption";
import {
  openDoc,
  openPageText,
  openTitle,
  sealDoc,
  sealPageText,
  sealTitle,
} from "~/features/pages/server/sealed-page";

const PAGES_PER_STEP = 50;
const FILES_PER_STEP = 5;
const FIRST_ID = "00000000-0000-0000-0000-000000000000";

type Values = unknown[];
interface Table<Row extends { id: string }> {
  name: string;
  columns: string;
  perStep: number;
  /** The rows that are not yet as the keys want them. */
  waiting: string;
  update: string;
  /** The values of `update` after the id. */
  change: (row: Row) => Values;
}

// Values are ready when the key that writes sealed them, or when they are plain and the setting says "plain".
function waitingText(keys: Keys, value: string) {
  return keys.write
    ? `(${value} <> '' and left(${value}, 16) <> '${keys.write.header}')`
    : `${value} ~ '${HEADER_PATTERN}'`;
}

function pages(keys: Keys): Table<{
  id: string;
  title: Stored<string>;
  doc: Stored<DocNode>;
  text: Stored<string>;
}> {
  return {
    name: "notes.page",
    columns: "id, title, doc, text",
    perStep: PAGES_PER_STEP,
    waiting: ["title", "text", "doc #>> '{}'"]
      .map((value) => waitingText(keys, `(${value})`))
      .join(" or "),
    // updated_at stays, so the desktop and phone apps do not fetch every page again.
    update:
      "update notes.page set title = $2, doc = $3::jsonb, text = $4, excerpt = $5 where id = $1",
    change: (row) => {
      const title = openTitle(keys, row);
      const doc = openDoc(keys, row);
      const text = openPageText(keys, row);
      const next = {
        id: row.id,
        title: sealTitle(keys, row.id, title),
        ...sealDoc(keys, row.id, doc),
        // The stored text, not one made again from the doc: Calendar's new tasks have none.
        ...sealPageText(keys, row.id, text),
      };
      if (
        openTitle(keys, next) !== title ||
        openPageText(keys, next) !== text ||
        JSON.stringify(openDoc(keys, next)) !== JSON.stringify(doc)
      )
        throw new SealError(
          `notes.page ${row.id} does not come back the same.`,
        );
      return [next.title, JSON.stringify(next.doc), next.text, next.excerpt];
    },
  };
}

function files(keys: Keys): Table<{ id: string; bytes: Stored<Buffer> }> {
  return {
    name: "notes.file",
    columns: "id, bytes",
    perStep: FILES_PER_STEP,
    waiting: keys.write
      ? `substring(bytes from 1 for 16) <> '${keys.write.header}'::bytea`
      : `encode(substring(bytes from 1 for 16), 'escape') ~ '${HEADER_PATTERN}'`,
    update: "update notes.file set bytes = $2 where id = $1",
    change: (row) => {
      const plain = openBytes(keys, "notes.file.bytes", row.id, row.bytes);
      const bytes = sealBytes(keys, "notes.file.bytes", row.id, plain);
      if (!openBytes(keys, "notes.file.bytes", row.id, bytes).equals(plain))
        throw new SealError(
          `notes.file ${row.id} does not come back the same.`,
        );
      return [bytes];
    },
  };
}

async function changeRow<Row extends { id: string }>(
  client: PoolClient,
  table: Table<Row>,
  row: Row,
) {
  await client.query("savepoint one_row");
  try {
    await client.query(table.update, [row.id, ...table.change(row)]);
    return true;
  } catch (error) {
    await client.query("rollback to savepoint one_row");
    console.error(
      `Left ${table.name} ${row.id} as it was: ${(error as Error).message}`,
    );
    return false;
  }
}

async function resealTable<Row extends { id: string }>(
  pool: Pool,
  table: Table<Row>,
  report: (line: string) => void,
) {
  const count = async () => {
    const found = await pool.query<{ n: number }>(
      `select count(*)::int as n from ${table.name} where ${table.waiting}`,
    );
    return found.rows[0]!.n;
  };
  const total = await count();
  report(`${table.name}: ${total} to change.`);
  let after = FIRST_ID;
  let changed = 0;
  for (;;) {
    const client = await pool.connect();
    let rows: Row[];
    try {
      await client.query("begin");
      // The lock holds back only a save of the same rows, for one step.
      const step = await client.query<Row>(
        `select ${table.columns} from ${table.name} where id > $1 and (${table.waiting})
         order by id limit ${table.perStep} for no key update`,
        [after],
      );
      rows = step.rows;
      for (const row of rows)
        if (await changeRow(client, table, row)) changed += 1;
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    const last = rows.at(-1);
    if (!last) break;
    after = last.id;
    report(`${table.name}: ${changed} of ${total} done.`);
  }
  const left = await count();
  report(`${table.name}: ${left} left.`);
  return left;
}

/**
 * Brings every page and image to what the keys want: sealed with the first key, or plain text with "plain".
 * It works in small transactions and skips ready rows, so it can stop at any time and run again.
 * Returns how many rows are left.
 */
export async function reseal(
  pool: Pool,
  keys: Keys,
  report: (line: string) => void = console.info,
) {
  const pagesLeft = await resealTable(pool, pages(keys), report);
  const filesLeft = await resealTable(pool, files(keys), report);
  return pagesLeft + filesLeft;
}
