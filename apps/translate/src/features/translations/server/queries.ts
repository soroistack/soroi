import type { BranchOverlay } from "~/features/branches/server/service";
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
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";
import { countOpenBranches } from "~/features/branches/server/service";
import { listComments } from "~/features/comments/server/service";
import { listLocations } from "~/features/locations/server/service";
import {
  changeSet,
  revision,
  translation,
  translationKey,
} from "~/features/translations/server/schema";
import { findStaleLocales } from "~/features/translations/translations";
import { authUser as user } from "~/platform/auth-tables";

export interface CellView {
  // The text on the branch being viewed, or main's text on main.
  value: string | null;
  // True when the branch changed this text. `mainValue` is then main's text.
  changed: boolean;
  mainValue: string | null;
}

export interface SheetFilter {
  q?: string;
  // Only keys that have no text in this locale.
  missing?: string;
  // On a branch: only keys the branch added or changed.
  changed?: boolean;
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

export interface SheetRow {
  id: string;
  key: string;
  description: string;
  updatedAt: Date;
  cells: Record<string, CellView>;
  stale: Record<string, string[]>;
  // Added on the branch being viewed. Main does not have it yet.
  isNew: boolean;
}

export async function getSheet(
  db: DbOrTx,
  projectId: string,
  filter: SheetFilter,
  overlay?: BranchOverlay | null,
): Promise<{ matching: number; rows: SheetRow[] }> {
  if (overlay) return getBranchSheet(db, projectId, filter, overlay);
  const conditions = [eq(translationKey.projectId, projectId)];
  const q = filter.q?.trim();
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    conditions.push(
      or(
        ilike(translationKey.key, pattern),
        sql`exists (select 1 from ${translation} where ${translation.keyId} = ${translationKey.id} and ${translation.value} ilike ${pattern})`,
      ) ?? sql`true`,
    );
  }
  if (filter.missing) {
    conditions.push(
      sql`not exists (select 1 from ${translation} where ${translation.keyId} = ${translationKey.id} and ${translation.locale} = ${filter.missing} and ${translation.value} is not null)`,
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
      changed: false,
      mainValue: cell.value,
    };
    cellsByKey.set(cell.keyId, row);
  }

  return {
    matching: totals?.matching ?? 0,
    rows: keys.map((key) => ({
      ...key,
      cells: cellsByKey.get(key.id) ?? {},
      stale: findStaleLocales(syncByKey.get(key.id) ?? {}),
      isNew: false,
    })),
  };
}

// A branch lays its texts and keys over main. Filters run here rather than in SQL, because a key
// may exist only on the branch. Projects hold thousands of keys, not millions, so one pass is fine.
async function getBranchSheet(
  db: DbOrTx,
  projectId: string,
  filter: SheetFilter,
  overlay: BranchOverlay,
) {
  const keys = await db
    .select({
      id: translationKey.id,
      key: translationKey.key,
      description: translationKey.description,
      updatedAt: translationKey.updatedAt,
    })
    .from(translationKey)
    .where(eq(translationKey.projectId, projectId));
  const cells = await db
    .select({
      keyId: translation.keyId,
      locale: translation.locale,
      value: translation.value,
      syncedAt: translation.syncedAt,
      contentChangedAt: translation.contentChangedAt,
    })
    .from(translation)
    .innerJoin(translationKey, eq(translationKey.id, translation.keyId))
    .where(eq(translationKey.projectId, projectId));

  const rows = new Map<string, SheetRow>();
  const byId = new Map<string, SheetRow>();
  const sync = new Map<string, Parameters<typeof findStaleLocales>[0]>();
  for (const key of keys) {
    const row = { ...key, cells: {}, stale: {}, isNew: false };
    rows.set(key.key, row);
    byId.set(key.id, row);
  }
  for (const cell of cells) {
    const row = byId.get(cell.keyId);
    if (!row) continue;
    row.cells[cell.locale] = {
      value: cell.value,
      changed: false,
      mainValue: cell.value,
    };
    const keySync = sync.get(row.key) ?? {};
    keySync[cell.locale] = cell;
    sync.set(row.key, keySync);
  }
  for (const [key, description] of overlay.keys) {
    if (rows.has(key)) continue;
    rows.set(key, {
      id: `branch:${key}`,
      key,
      description,
      updatedAt: new Date(0),
      cells: {},
      stale: {},
      isNew: true,
    });
  }
  for (const [id, text] of overlay.texts) {
    const [key = "", locale = ""] = id.split("\u0000");
    const row = rows.get(key);
    if (!row) continue;
    row.cells[locale] = {
      value: text.value,
      changed: true,
      mainValue: row.cells[locale]?.mainValue ?? null,
    };
  }
  for (const [key, keySync] of sync) {
    const row = rows.get(key);
    if (row) row.stale = findStaleLocales(keySync);
  }

  const q = filter.q?.trim().toLowerCase();
  const matching = [...rows.values()]
    .filter((row) => {
      const cellList = Object.values(row.cells);
      if (
        q &&
        !row.key.toLowerCase().includes(q) &&
        !cellList.some((cell) => cell.value?.toLowerCase().includes(q))
      )
        return false;
      if (filter.missing && row.cells[filter.missing]?.value) return false;
      if (
        filter.changed &&
        !row.isNew &&
        !cellList.some((cell) => cell.changed)
      )
        return false;
      if (filter.stale && Object.keys(row.stale).length === 0) return false;
      return true;
    })
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { matching: matching.length, rows: matching.slice(0, filter.limit) };
}

// Filled counts per locale, keys, open branches and stale texts. For the sheet header and project cards.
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
    stats.set(id, { keys: 0, branches: 0, stale: 0, filled: {} });
  for (const [id, total] of await countOpenBranches(db, projectIds)) {
    const entry = stats.get(id);
    if (entry) entry.branches = total;
  }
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
  }
  return stats;
}

export interface ProjectStats {
  keys: number;
  // Branches that are not merged yet.
  branches: number;
  // Keys with a text that may be stale.
  stale: number;
  filled: Record<string, number>;
}

const authorColumns = {
  authorName: user.name,
  authorEmail: user.email,
};

export async function getKeyDetail(
  db: DbOrTx,
  projectId: string,
  key: string,
  overlay?: BranchOverlay | null,
) {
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
      branch: changeSet.branch,
      mergedBranch: changeSet.mergedBranch,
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

  const branchDescription = overlay?.keys.get(key);
  if (!row && branchDescription === undefined && history.length === 0)
    return null;
  const views: Record<string, CellView> = {};
  for (const cell of cells)
    views[cell.locale] = {
      value: cell.value,
      changed: false,
      mainValue: cell.value,
    };
  for (const [id, text] of overlay?.texts ?? []) {
    const [textKey, locale = ""] = id.split("\u0000");
    if (textKey !== key) continue;
    views[locale] = {
      value: text.value,
      changed: true,
      mainValue: views[locale]?.mainValue ?? null,
    };
  }
  return {
    key: row ?? null,
    // Set when the viewed branch added this key and main does not have it yet.
    branchKey:
      !row && branchDescription !== undefined
        ? { description: branchDescription }
        : null,
    cells: views,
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
  // `branch` undefined lists every change set, null only main's, a name only that branch's.
  options: { limit: number; beforeNumber?: number; branch?: string | null },
) {
  const sets = await db
    .select({
      id: changeSet.id,
      number: changeSet.number,
      message: changeSet.message,
      source: changeSet.source,
      tokenName: changeSet.tokenName,
      branch: changeSet.branch,
      mergedBranch: changeSet.mergedBranch,
      createdAt: changeSet.createdAt,
      ...authorColumns,
    })
    .from(changeSet)
    .leftJoin(user, eq(user.id, changeSet.authorId))
    .where(
      and(
        eq(changeSet.projectId, projectId),
        options.branch === null
          ? isNull(changeSet.branch)
          : options.branch
            ? eq(changeSet.branch, options.branch)
            : undefined,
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
      branch: changeSet.branch,
      mergedBranch: changeSet.mergedBranch,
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

// What `translate pull` writes: main's texts, or a branch's texts laid over main.
export async function exportTexts(
  db: DbOrTx,
  projectId: string,
  overlay?: BranchOverlay | null,
) {
  const rows = await db
    .select({
      key: translationKey.key,
      description: translationKey.description,
      locale: translation.locale,
      value: translation.value,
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
    if (!row.locale || row.value === null) continue;
    entry.values[row.locale] = row.value;
  }
  for (const [key, description] of overlay?.keys ?? []) {
    if (!keys.has(key)) keys.set(key, { key, description, values: {} });
  }
  for (const [id, text] of overlay?.texts ?? []) {
    const [key = "", locale = ""] = id.split("\u0000");
    const entry = keys.get(key);
    if (!entry) continue;
    if (text.value === null) delete entry.values[locale];
    else entry.values[locale] = text.value;
  }

  const [latest] = await db
    .select({ number: changeSet.number, createdAt: changeSet.createdAt })
    .from(changeSet)
    .where(eq(changeSet.projectId, projectId))
    .orderBy(desc(changeSet.number))
    .limit(1);
  return {
    keys: [...keys.values()].sort((a, b) =>
      a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
    ),
    latestChange: latest ?? null,
  };
}
