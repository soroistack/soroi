import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { createInterface } from "node:readline";
import { createGunzip } from "node:zlib";
import pg from "pg";

// map.place and map.parking come from two gzipped files of JSON lines, one array per row
// in the column order below. The image builds them; its release command loads them here.
// Rows stream in batches, so the load stays small in memory on the server.

const PLACE_COLUMNS = [
  "id",
  "name",
  "kind",
  "address",
  "area",
  "lng",
  "lat",
  "rank",
  "search",
];
const PARKING_COLUMNS = [
  "id",
  "name",
  "kind",
  "fee",
  "capacity",
  "access",
  "lng",
  "lat",
];
const BATCH = 2000;

async function fileHash(path: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function* lines(path: string) {
  const input = createReadStream(path).pipe(createGunzip());
  for await (const line of createInterface({ input, crlfDelay: Infinity }))
    if (line) yield JSON.parse(line) as unknown[];
}

async function insertAll(
  client: pg.Client,
  table: string,
  columns: string[],
  path: string,
) {
  let rows: unknown[][] = [];
  let count = 0;
  const flush = async () => {
    if (!rows.length) return;
    const values = rows.flat();
    const tuples = rows.map(
      (_, j) =>
        `(${columns.map((__, k) => `$${j * columns.length + k + 1}`).join(",")})`,
    );
    await client.query(
      `insert into ${table} (${columns.join(", ")}) values ${tuples.join(",")} on conflict (id) do nothing`,
      values,
    );
    count += rows.length;
    rows = [];
  };
  for await (const row of lines(path)) {
    rows.push(row);
    if (rows.length === BATCH) await flush();
  }
  await flush();
  return count;
}

/**
 * Replaces map.place and map.parking with the rows in the files. Skips the load when the
 * same files were loaded before, so a release without new data takes no time.
 */
export async function loadPlaces(
  connectionString: string,
  files: { places: string; parking: string },
) {
  if (!existsSync(files.places) || !existsSync(files.parking)) {
    console.info("No places files, so the places stay as they are.");
    return;
  }
  const stamp = `${await fileHash(files.places)}:${await fileHash(files.parking)}`;
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const last = await client.query<{ stamp: string }>(
      "select stamp from map.data_import where name = 'places'",
    );
    if (last.rows[0]?.stamp === stamp) {
      console.info("Places are up to date.");
      return;
    }
    await client.query("begin");
    await client.query("truncate map.place, map.parking");
    const places = await insertAll(
      client,
      "map.place",
      PLACE_COLUMNS,
      files.places,
    );
    const lots = await insertAll(
      client,
      "map.parking",
      PARKING_COLUMNS,
      files.parking,
    );
    await client.query(
      `insert into map.data_import (name, stamp) values ('places', $1)
       on conflict (name) do update set stamp = excluded.stamp, imported_at = now()`,
      [stamp],
    );
    await client.query("commit");
    console.info(`Loaded ${places} places and ${lots} parking lots.`);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}
