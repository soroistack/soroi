import { SQL } from "bun";

// Bun's SQL client takes the database name from PGDATABASE over the one in the URL. Hosts set PG*
// for the app's own database, and the Soroi auth client must not follow it. The URL wins here.
export function postgresClient(url: string, max: number) {
  const database = decodeURIComponent(new URL(url).pathname.slice(1));
  return new SQL({ url, max, ...(database ? { database } : {}) });
}
