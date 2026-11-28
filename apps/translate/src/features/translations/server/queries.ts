import type { DbOrTx } from "~/platform/db";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { listComments } from "~/features/comments/server/service";
import { listLocations } from "~/features/locations/server/service";
import {
  changeSet,
  revision,
  translation,
  translationKey,
} from "~/features/translations/server/schema";
import { findStaleLocales } from "~/features/translations/translations";

export interface CellView {
  value: string | null;
  draftValue: string | null;
  draftGroup: string | null;
}

export interface SheetFilter {
  q?: string;
  // Only keys that have no live text in this locale.
  missing?: string;
  drafts?: boolean;
  // Only keys with a text that may be stale.
  stale?: boolean;
  limit: number;
}

// True when one of the key's texts is older than a replaced text in another language. Mirrors findStaleLocales.
const hasStaleText = sql`exists (
  select 1 from ${translation} as mine
  join ${translation} as newer on newer.key_id = mine.key_id and newer.locale <> mine.locale
  where mine.key_id = ${translationKey.id}
    and mine.value is not null and newer.value is not null
    and newer.content_changed_at > coalesce(mine.synced_at, 'epoch'::timestamptz)
)`;

function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export async function getSheet(
  db: DbOrTx,
  projectId: string,
  filter: SheetFilter,
) {
  const conditions = [eq(translationKey.projectId, projectId)];
  const q = filter.q?.trim();
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(
      or(
        ilike(translationKey.key, pattern),
        sql`exists (select 1 from ${translation} where ${translation.keyId} = ${translationKey.id} and (${translation.value} ilike ${pattern} or ${translation.draftValue} ilike ${pattern}))`,
      ) ?? sql`true`,
    );
  }
  if (filter.missing) {
    conditions.push(
      sql`not exists (select 1 from ${translation} where ${translation.keyId} = ${translationKey.id} and ${translation.locale} = ${filter.missing} and ${translation.value} is not null)`,
    );
  }
  if (filter.drafts) {
    conditions.push(
      sql`exists (select 1 from ${translation} where ${translation.keyId} = ${translationKey.id} and ${translation.draftValue} is not null)`,
    );
  }
  if (filter.stale) conditions.push(hasStaleText);
  const where = and(...conditions);

  const [totals] = await db
    .select({ matching: count() })
    .from(translationKey)
    .where(where);
  const keys = await db
    .select({
      id: translationKey.id,
      key: translationKey.key,
      description: translationKey.description,
      updatedAt: translationKey.updatedAt,
    })
    .from(translationKey)
    .where(where)
    .orderBy(asc(translationKey.key))
    .limit(filter.limit);

  const cells =
    keys.length === 0
      ? []
      : await db
          .select({
            keyId: translation.keyId,
            locale: translation.locale,
            value: translation.value,
            draftValue: translation.draftValue,
            draftGroup: translation.draftGroup,
            syncedAt: translation.syncedAt,
            contentChangedAt: translation.contentChangedAt,
          })
          .from(translation)
          .where(
            inArray(
              translation.keyId,
              keys.map((key) => key.id),
            ),
          );
  const cellsByKey = new Map<string, Record<string, CellView>>();
  const syncByKey = new Map<
    string,
    Record<string, Parameters<typeof findStaleLocales>[0][string]>
  >();
  for (const cell of cells) {
    const sync = syncByKey.get(cell.keyId) ?? {};
    sync[cell.locale] = cell;
    syncByKey.set(cell.keyId, sync);
    const row = cellsByKey.get(cell.keyId) ?? {};
    row[cell.locale] = {
      value: cell.value,
      draftValue: cell.draftValue,
      draftGroup: cell.draftGroup,
    };
    cellsByKey.set(cell.keyId, row);
  }

  return {
    matching: totals?.matching ?? 0,
    rows: keys.map((key) => ({
      ...key,
      cells: cellsByKey.get(key.id) ?? {},
      stale: findStaleLocales(syncByKey.get(key.id) ?? {}),
    })),
  };
}

// Filled counts per locale and the number of keys and drafts. For the sheet header and project cards.
export async function getProjectStats(db: DbOrTx, projectIds: string[]) {
  if (projectIds.length === 0) return new Map<string, ProjectStats>();
  const keyCounts = await db
    .select({ projectId: translationKey.projectId, keys: count() })
    .from(translationKey)
    .where(inArray(translationKey.projectId, projectIds))
    .groupBy(translationKey.projectId);
  const filled = await db
    .select({
      projectId: translationKey.projectId,
      locale: translation.locale,
      filled: sql<number>`count(${translation.value})::int`,
      drafts: sql<number>`count(${translation.draftValue})::int`,
    })
    .from(translation)
    .innerJoin(translationKey, eq(translationKey.id, translation.keyId))
    .where(inArray(translationKey.projectId, projectIds))
    .groupBy(translationKey.projectId, translation.locale);

  const staleCounts = await db
    .select({ projectId: translationKey.projectId, stale: count() })
    .from(translationKey)
    .where(and(inArray(translationKey.projectId, projectIds), hasStaleText))
    .groupBy(translationKey.projectId);

  const stats = new Map<string, ProjectStats>();
  for (const id of projectIds)
    stats.set(id, { keys: 0, drafts: 0, stale: 0, filled: {} });
  for (const row of staleCounts) {
    const entry = stats.get(row.projectId);
    if (entry) entry.stale = row.stale;
  }
  for (const row of keyCounts) {
    const entry = stats.get(row.projectId);
    if (entry) entry.keys = row.keys;
  }
  for (const row of filled) {
    const entry = stats.get(row.projectId);
    if (!entry) continue;
    entry.filled[row.locale] = row.filled;
    entry.drafts += row.drafts;
  }
  return stats;
}

export interface ProjectStats {
  keys: number;
  drafts: number;
  // Keys with a text that may be stale.
  stale: number;
  filled: Record<string, number>;
}

const authorColumns = {
  authorName: user.name,
  authorEmail: user.email,
};

export async function getKeyDetail(db: DbOrTx, projectId: string, key: string) {
  const [row] = await db
    .select({
      id: translationKey.id,
      key: translationKey.key,
      description: translationKey.description,
      createdAt: translationKey.createdAt,
      updatedAt: translationKey.updatedAt,
    })
    .from(translationKey)
    .where(
      and(eq(translationKey.projectId, projectId), eq(translationKey.key, key)),
    );

  const cells = row
    ? await db
        .select({
          locale: translation.locale,
          value: translation.value,
          draftValue: translation.draftValue,
          draftGroup: translation.draftGroup,
          updatedAt: translation.updatedAt,
          updatedBy: user.name,
          syncedAt: translation.syncedAt,
          contentChangedAt: translation.contentChangedAt,
        })
        .from(translation)
        .leftJoin(user, eq(user.id, translation.updatedById))
        .where(eq(translation.keyId, row.id))
    : [];

  // By name, so the history also covers the key's earlier lives before a delete.
  const history = await db
    .select({
      id: revision.id,
      locale: revision.locale,
      kind: revision.kind,
      before: revision.before,
      after: revision.after,
      draftGroup: revision.draftGroup,
      createdAt: revision.createdAt,
      changeNumber: changeSet.number,
      message: changeSet.message,
      source: changeSet.source,
      tokenName: changeSet.tokenName,
      ...authorColumns,
    })
    .from(revision)
    .innerJoin(changeSet, eq(changeSet.id, revision.changeSetId))
    .leftJoin(user, eq(user.id, changeSet.authorId))
    .where(and(eq(revision.projectId, projectId), eq(revision.keyName, key)))
    .orderBy(desc(revision.seq))
    .limit(200);

  if (!row && history.length === 0) return null;
  return {
    key: row ?? null,
    cells: Object.fromEntries(cells.map((cell) => [cell.locale, cell])),
    stale: findStaleLocales(
      Object.fromEntries(cells.map((cell) => [cell.locale, cell])),
    ),
    history,
    comments: row ? await listComments(db, row.id) : [],
    locations: row ? await listLocations(db, row.id) : [],
  };
}

export async function listChangeSets(
  db: DbOrTx,
  projectId: string,
  options: { limit: number; beforeNumber?: number },
) {
  const sets = await db
    .select({
      id: changeSet.id,
      number: changeSet.number,
      message: changeSet.message,
      source: changeSet.source,
      tokenName: changeSet.tokenName,
      createdAt: changeSet.createdAt,
      ...authorColumns,
    })
    .from(changeSet)
    .leftJoin(user, eq(user.id, changeSet.authorId))
    .where(
      and(
        eq(changeSet.projectId, projectId),
        options.beforeNumber
          ? lt(changeSet.number, options.beforeNumber)
          : undefined,
      ),
    )
    .orderBy(desc(changeSet.number))
    .limit(options.limit);
  if (sets.length === 0) return [];

  const counts = await db
    .select({
      changeSetId: revision.changeSetId,
      kind: revision.kind,
      total: count(),
      keys: sql<string[]>`(array_agg(distinct ${revision.keyName}))[1:4]`,
    })
    .from(revision)
    .where(
      inArray(
        revision.changeSetId,
        sets.map((set) => set.id),
      ),
    )
    .groupBy(revision.changeSetId, revision.kind);

  return sets.map((set) => {
    const mine = counts.filter((row) => row.changeSetId === set.id);
    const kinds = Object.fromEntries(mine.map((row) => [row.kind, row.total]));
    const keys = [...new Set(mine.flatMap((row) => row.keys))].slice(0, 4);
    return { ...set, kinds, keys };
  });
}

export async function getChangeSet(
  db: DbOrTx,
  projectId: string,
  number: number,
) {
  const [set] = await db
    .select({
      id: changeSet.id,
      number: changeSet.number,
      message: changeSet.message,
      source: changeSet.source,
      tokenName: changeSet.tokenName,
      createdAt: changeSet.createdAt,
      ...authorColumns,
    })
    .from(changeSet)
    .leftJoin(user, eq(user.id, changeSet.authorId))
    .where(
      and(eq(changeSet.projectId, projectId), eq(changeSet.number, number)),
    );
  if (!set) return null;
  const revisions = await db
    .select({
      id: revision.id,
      keyName: revision.keyName,
      keyExists: isNotNull(revision.keyId),
      locale: revision.locale,
      kind: revision.kind,
      before: revision.before,
      after: revision.after,
      draftGroup: revision.draftGroup,
    })
    .from(revision)
    .where(eq(revision.changeSetId, set.id))
    .orderBy(asc(revision.keyName), asc(revision.seq));
  return { ...set, revisions };
}

export async function listDrafts(db: DbOrTx, projectId: string) {
  return db
    .select({
      key: translationKey.key,
      locale: translation.locale,
      value: translation.value,
      draftValue: sql<string>`${translation.draftValue}`,
      draftGroup: sql<string>`coalesce(${translation.draftGroup}, '')`,
      updatedAt: translation.updatedAt,
      updatedBy: user.name,
    })
    .from(translation)
    .innerJoin(translationKey, eq(translationKey.id, translation.keyId))
    .leftJoin(user, eq(user.id, translation.updatedById))
    .where(
      and(
        eq(translationKey.projectId, projectId),
        isNotNull(translation.draftValue),
      ),
    )
    .orderBy(
      asc(translation.draftGroup),
      asc(translationKey.key),
      asc(translation.locale),
    );
}

// What `translate pull` writes. With drafts, a draft text replaces the live one.
export async function exportTexts(
  db: DbOrTx,
  projectId: string,
  options: { drafts: boolean; group?: string },
) {
  const rows = await db
    .select({
      key: translationKey.key,
      description: translationKey.description,
      locale: translation.locale,
      value: translation.value,
      draftValue: translation.draftValue,
      draftGroup: translation.draftGroup,
    })
    .from(translationKey)
    .leftJoin(translation, eq(translation.keyId, translationKey.id))
    .where(eq(translationKey.projectId, projectId))
    .orderBy(asc(translationKey.key));

  const keys = new Map<
    string,
    { key: string; description: string; values: Record<string, string> }
  >();
  for (const row of rows) {
    const entry = keys.get(row.key) ?? {
      key: row.key,
      description: row.description,
      values: {},
    };
    keys.set(row.key, entry);
    if (!row.locale) continue;
    const useDraft =
      options.drafts &&
      row.draftValue !== null &&
      (!options.group || row.draftGroup === options.group);
    const text = useDraft ? row.draftValue : row.value;
    if (text !== null) entry.values[row.locale] = text;
  }

  const [latest] = await db
    .select({ number: changeSet.number, createdAt: changeSet.createdAt })
    .from(changeSet)
    .where(eq(changeSet.projectId, projectId))
    .orderBy(desc(changeSet.number))
    .limit(1);
  return { keys: [...keys.values()], latestChange: latest ?? null };
}
