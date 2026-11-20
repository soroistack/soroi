import type { ServerCatalogData } from "~/features/servers/server/catalog";
import type { DbOrTx } from "~/platform/db";
import { sql } from "drizzle-orm";
import { LOCATION_CODES } from "~/features/locations/locations";
import { defaultServerCatalog } from "~/features/servers/server/catalog";
import { ServerTypeStock } from "~/features/servers/server/schema";

type StockRow = typeof ServerTypeStock.$inferSelect;
type StockRecord = Pick<
  StockRow,
  | "available"
  | "lastAvailableAt"
  | "lastAvailableSince"
  | "firstCheckedAt"
  | "checkedAt"
>;

export function nextStockRecord(
  previous: StockRecord | null,
  available: boolean,
  now: Date,
): StockRecord {
  if (!previous) {
    return {
      available,
      lastAvailableAt: available ? now : null,
      lastAvailableSince: available ? now : null,
      firstCheckedAt: now,
      checkedAt: now,
    };
  }
  const startsSpell = available && !previous.available;
  return {
    available,
    lastAvailableAt: available ? now : previous.lastAvailableAt,
    lastAvailableSince: startsSpell
      ? now
      : (previous.lastAvailableSince ?? (available ? now : null)),
    firstCheckedAt: previous.firstCheckedAt,
    checkedAt: now,
  };
}

const stockKey = (serverType: string, location: string) =>
  `${serverType}|${location}`;

export async function readStockHistory(db: DbOrTx) {
  const rows = await db.select().from(ServerTypeStock);
  return new Map(
    rows.map((row) => [stockKey(row.serverType, row.location), row]),
  );
}

export function lastInStock(
  history: Map<string, StockRow>,
  serverType: string,
  location: string,
) {
  const row = history.get(stockKey(serverType, location));
  if (!row) return { location, at: null, forMinutes: null, trackedSince: null };
  return {
    location,
    at: row.lastAvailableAt,
    forMinutes:
      row.lastAvailableAt && row.lastAvailableSince
        ? Math.round(
            (row.lastAvailableAt.getTime() - row.lastAvailableSince.getTime()) /
              60_000,
          )
        : null,
    trackedSince: row.firstCheckedAt,
  };
}

export async function recordStock(
  db: DbOrTx,
  catalog: ServerCatalogData,
  now: Date,
) {
  const history = await readStockHistory(db);
  const values = catalog.serverTypes
    .filter((type) => type.deprecation === null)
    .flatMap((type) =>
      type.locations
        .filter(
          (entry) =>
            entry.deprecation === null &&
            LOCATION_CODES.some((code) => code === entry.location),
        )
        .map((entry) => ({
          serverType: type.name,
          location: entry.location,
          ...nextStockRecord(
            history.get(stockKey(type.name, entry.location)) ?? null,
            entry.available,
            now,
          ),
        })),
    );
  if (values.length === 0) return 0;
  await db
    .insert(ServerTypeStock)
    .values(values)
    .onConflictDoUpdate({
      target: [ServerTypeStock.serverType, ServerTypeStock.location],
      set: {
        available: sql`excluded.available`,
        lastAvailableAt: sql`excluded.last_available_at`,
        lastAvailableSince: sql`excluded.last_available_since`,
        checkedAt: sql`excluded.checked_at`,
      },
    });
  return values.length;
}

// Every project sees the same stock, so the pool's catalog serves all workspaces.
export async function recordCurrentStock(db: DbOrTx, now = new Date()) {
  const catalog = await defaultServerCatalog.refresh(db, {
    hetznerProjectId: null,
  });
  return recordStock(db, catalog, now);
}
