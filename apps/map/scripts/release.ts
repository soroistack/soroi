import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

import { loadPlaces } from "./data/load-places";

// The release command of the image. It migrates only this app's own schema.
const pool = new pg.Pool({
  connectionString: process.env.POSTGRES_URL,
  options: "-c timezone=UTC",
});

async function release() {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "drizzle",
    migrationsSchema: "drizzle",
    migrationsTable: "__map_migrations",
  });
  await pool.end();
  console.info("Migrated.");
  // The image carries the places files built from the OSM extract (see the Dockerfile).
  const dir = process.env.MAP_DATA_DIR ?? "data";
  await loadPlaces(process.env.POSTGRES_URL ?? "", {
    places: resolve(dir, "places.jsonl.gz"),
    parking: resolve(dir, "parking.jsonl.gz"),
  });
}

release().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
