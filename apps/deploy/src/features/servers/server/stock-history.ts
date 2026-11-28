import type { ServerCatalogData } from "~/features/servers/server/catalog";
import type { DbOrTx } from "~/platform/db";
import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  or,
  sql,
} from "drizzle-orm";
import { LOCATION_CODES } from "~/features/locations/locations";
import { defaultServerCatalog } from "~/features/servers/server/catalog";
import {
  ServerTypeStock,
  ServerTypeStockSpell,
} from "~/features/servers/server/schema";
import { STOCK_HISTORY_DAYS } from "~/features/servers/stock-history-view";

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

// Decides from the open spell, not the previous sample, so a missed write heals on the next tick.
export function stockSpellChange(available: boolean, hasOpenSpell: boolean) {
  if (available && !hasOpenSpell) return "open";
  if (!available && hasOpenSpell) return "close";
  return null;
}

const DAY_MS = 86_400_000;
const SPELL_RETENTION_DAYS = 30;
const MAX_HISTORY_SPELLS = 200;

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
  const openSpells = await db
    .select({
      id: ServerTypeStockSpell.id,
      serverType: ServerTypeStockSpell.serverType,
      location: ServerTypeStockSpell.location,
    })
    .from(ServerTypeStockSpell)
    .where(isNull(ServerTypeStockSpell.endedAt));
  const openSpellIds = new Map(
    openSpells.map((spell) => [
      stockKey(spell.serverType, spell.location),
      spell.id,
    ]),
  );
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
  const opened = [];
  const closedIds = [];
  for (const value of values) {
    const openSpellId = openSpellIds.get(
      stockKey(value.serverType, value.location),
    );
    const change = stockSpellChange(value.available, openSpellId !== undefined);
    if (change === "open") {
      opened.push({
        serverType: value.serverType,
        location: value.location,
        startedAt: value.lastAvailableSince ?? now,
      });
    }
    if (change === "close" && openSpellId) closedIds.push(openSpellId);
  }
  if (values.length > 0) {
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
  }
  if (opened.length > 0) {
    await db.insert(ServerTypeStockSpell).values(opened).onConflictDoNothing();
  }
  if (closedIds.length > 0) {
    await db
      .update(ServerTypeStockSpell)
      .set({ endedAt: now })
      .where(inArray(ServerTypeStockSpell.id, closedIds));
  }
  await db
    .delete(ServerTypeStockSpell)
    .where(
      lt(
        ServerTypeStockSpell.endedAt,
        new Date(now.getTime() - SPELL_RETENTION_DAYS * DAY_MS),
      ),
    );
  return values.length;
}

// The spells that overlap the last STOCK_HISTORY_DAYS, newest first.
export async function getStockHistory(
  db: DbOrTx,
  pair: { serverType: string; location: string },
  now: Date,
) {
  const windowStart = new Date(now.getTime() - STOCK_HISTORY_DAYS * DAY_MS);
  const [row] = await db
    .select({
      available: ServerTypeStock.available,
      firstCheckedAt: ServerTypeStock.firstCheckedAt,
      lastAvailableAt: ServerTypeStock.lastAvailableAt,
    })
    .from(ServerTypeStock)
    .where(
      and(
        eq(ServerTypeStock.serverType, pair.serverType),
        eq(ServerTypeStock.location, pair.location),
      ),
    );
  const spells = await db
    .select({
      startedAt: ServerTypeStockSpell.startedAt,
      endedAt: ServerTypeStockSpell.endedAt,
    })
    .from(ServerTypeStockSpell)
    .where(
      and(
        eq(ServerTypeStockSpell.serverType, pair.serverType),
        eq(ServerTypeStockSpell.location, pair.location),
        lte(ServerTypeStockSpell.startedAt, now),
        or(
          isNull(ServerTypeStockSpell.endedAt),
          gte(ServerTypeStockSpell.endedAt, windowStart),
        ),
      ),
    )
    .orderBy(desc(ServerTypeStockSpell.startedAt))
    .limit(MAX_HISTORY_SPELLS);
  return {
    trackedSince: row?.firstCheckedAt ?? null,
    availableNow: row?.available ?? false,
    lastSeenAt: row?.lastAvailableAt ?? null,
    spells,
  };
}

// Every project sees the same stock, so the pool's catalog serves all workspaces.
export async function recordCurrentStock(db: DbOrTx, now = new Date()) {
  const catalog = await defaultServerCatalog.refresh(db, {
    hetznerProjectId: null,
  });
  return recordStock(db, catalog, now);
}
