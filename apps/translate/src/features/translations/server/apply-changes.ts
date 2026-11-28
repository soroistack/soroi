import type {
  ChangeSourceName,
  Edit,
} from "~/features/translations/translations";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import { project, projectLocale } from "~/features/projects/server/schema";
import {
  changeSet,
  revision,
  translation,
  translationKey,
} from "~/features/translations/server/schema";
import {
  DEFAULT_DRAFT_GROUP,
  editSchema,
  findNestingConflict,
  findStaleLocales,
  messageSchema,
} from "~/features/translations/translations";

export interface ChangeActor {
  userId: string | null;
  source: ChangeSourceName;
  tokenName?: string | null;
}

export type ApplyFailure =
  | { ok: false; reason: "invalid"; message: string }
  | { ok: false; reason: "unknown_locale"; locale: string }
  | { ok: false; reason: "unknown_key"; key: string }
  | { ok: false; reason: "key_exists"; key: string }
  | { ok: false; reason: "nesting_conflict"; key: string; other: string };

export interface ApplySummary {
  keysCreated: number;
  keysDeleted: number;
  valuesChanged: number;
  draftsChanged: number;
}

export type ApplyResult =
  | {
      ok: true;
      changeSet: { id: string; number: number } | null;
      summary: ApplySummary;
    }
  | ApplyFailure;

interface Cell {
  value: string | null;
  draftValue: string | null;
  draftGroup: string | null;
  syncedAt: Date | null;
  contentChangedAt: Date | null;
  // Set in this change set: the text was written or checked, or an existing text was replaced.
  synced: boolean;
  contentChanged: boolean;
  dirty: boolean;
}

interface KeyState {
  id: string | null;
  key: string;
  description: string;
  cells: Map<string, Cell>;
  isNew: boolean;
  deleted: boolean;
  dirty: boolean;
  // Languages that were stale before this change set. Updating one of them catches up, it adds no new content.
  staleAtLoad?: Record<string, string[]>;
}

type RevisionRow = Omit<
  typeof revision.$inferInsert,
  "changeSetId" | "projectId"
>;

export interface ApplyOptions {
  // An edit on a key that does not exist creates it. The CLI and MCP use this.
  createMissingKeys?: boolean;
}

function emptyCell(): Cell {
  return {
    value: null,
    draftValue: null,
    draftGroup: null,
    syncedAt: null,
    contentChangedAt: null,
    synced: false,
    contentChanged: false,
    dirty: false,
  };
}

function normalize(value: string | null) {
  return value === "" ? null : value;
}

// The one write path. Every change from the web, the CLI, MCP and the in-page editor goes through here,
// so every change gets a change set and a revision per cell.
export async function applyChanges(
  db: DbOrTx,
  input: {
    projectId: string;
    actor: ChangeActor;
    message: string;
    edits: Edit[];
  },
  options: ApplyOptions = {},
): Promise<ApplyResult> {
  const message = messageSchema.safeParse(input.message);
  if (!message.success) {
    return {
      ok: false,
      reason: "invalid",
      message: message.error.issues[0]?.message ?? "Write a message.",
    };
  }
  const parsed = editSchema.array().max(5000).safeParse(input.edits);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      ok: false,
      reason: "invalid",
      message: `${issue?.path.join(".") ?? ""}: ${issue?.message ?? "Invalid edit."}`,
    };
  }
  const edits = parsed.data;

  return db.transaction(async (tx) => {
    // Locks the project row, so change numbers stay in order.
    const [locked] = await tx
      .select({ changeCount: project.changeCount })
      .from(project)
      .where(eq(project.id, input.projectId))
      .for("update");
    if (!locked) throw new Error(`Project ${input.projectId} not found`);

    const locales = new Set(
      (
        await tx
          .select({ code: projectLocale.code })
          .from(projectLocale)
          .where(eq(projectLocale.projectId, input.projectId))
      ).map((row) => row.code),
    );

    const allKeys = await tx
      .select({
        id: translationKey.id,
        key: translationKey.key,
        description: translationKey.description,
      })
      .from(translationKey)
      .where(eq(translationKey.projectId, input.projectId));
    const keyNames = new Set(allKeys.map((row) => row.key));
    const touchedNames = new Set(edits.map((edit) => edit.key));
    const touchedRows = allKeys.filter((row) => touchedNames.has(row.key));

    const state = new Map<string, KeyState>();
    for (const row of touchedRows) {
      state.set(row.key, {
        id: row.id,
        key: row.key,
        description: row.description,
        cells: new Map(),
        isNew: false,
        deleted: false,
        dirty: false,
      });
    }
    if (touchedRows.length > 0) {
      const cells = await tx
        .select()
        .from(translation)
        .where(
          inArray(
            translation.keyId,
            touchedRows.map((row) => row.id),
          ),
        );
      const byId = new Map(touchedRows.map((row) => [row.id, row.key]));
      for (const cell of cells) {
        const keyName = byId.get(cell.keyId);
        if (!keyName) continue;
        state.get(keyName)?.cells.set(cell.locale, {
          value: cell.value,
          draftValue: cell.draftValue,
          draftGroup: cell.draftGroup,
          syncedAt: cell.syncedAt,
          contentChangedAt: cell.contentChangedAt,
          synced: false,
          contentChanged: false,
          dirty: false,
        });
      }
    }

    for (const key of state.values()) {
      key.staleAtLoad = findStaleLocales(Object.fromEntries(key.cells));
    }

    const revisions: RevisionRow[] = [];
    const deletedIds: string[] = [];
    const summary: ApplySummary = {
      keysCreated: 0,
      keysDeleted: 0,
      valuesChanged: 0,
      draftsChanged: 0,
    };

    function createKey(
      key: string,
      description: string,
    ): KeyState | ApplyFailure {
      const other = findNestingConflict(key, keyNames);
      if (other) return { ok: false, reason: "nesting_conflict", key, other };
      const created: KeyState = {
        id: null,
        key,
        description,
        cells: new Map(),
        isNew: true,
        deleted: false,
        dirty: true,
      };
      state.set(key, created);
      keyNames.add(key);
      summary.keysCreated += 1;
      revisions.push({
        keyName: key,
        kind: "key_created",
        after: description || null,
      });
      return created;
    }

    function liveKey(key: string): KeyState | ApplyFailure {
      const found = state.get(key);
      if (found && !found.deleted) return found;
      if (options.createMissingKeys) return createKey(key, "");
      return { ok: false, reason: "unknown_key", key };
    }

    for (const edit of edits) {
      if ("locale" in edit && !locales.has(edit.locale)) {
        return { ok: false, reason: "unknown_locale", locale: edit.locale };
      }
      if (edit.type === "createKey") {
        const existing = state.get(edit.key);
        if (existing && !existing.deleted) {
          if (options.createMissingKeys) continue;
          return { ok: false, reason: "key_exists", key: edit.key };
        }
        const created = createKey(edit.key, edit.description);
        if ("ok" in created) return created;
        continue;
      }
      const target = liveKey(edit.key);
      if ("ok" in target) return target;

      if (edit.type === "deleteKey") {
        target.deleted = true;
        if (target.id) deletedIds.push(target.id);
        keyNames.delete(target.key);
        summary.keysDeleted += 1;
        const values = Object.fromEntries(
          [...target.cells].map(([locale, cell]) => [locale, cell.value]),
        );
        revisions.push({
          keyName: target.key,
          kind: "key_deleted",
          before: JSON.stringify(values),
        });
        continue;
      }
      if (edit.type === "describe") {
        if (edit.description === target.description) continue;
        revisions.push({
          keyName: target.key,
          kind: "description",
          before: target.description || null,
          after: edit.description || null,
        });
        target.description = edit.description;
        target.dirty = true;
        continue;
      }

      const cell = target.cells.get(edit.locale) ?? emptyCell();
      target.cells.set(edit.locale, cell);

      if (edit.type === "discardDraft") {
        if (cell.draftValue === null) continue;
        revisions.push({
          keyName: target.key,
          locale: edit.locale,
          kind: "draft",
          before: cell.draftValue,
          draftGroup: cell.draftGroup,
        });
        cell.draftValue = null;
        cell.draftGroup = null;
        cell.dirty = true;
        summary.draftsChanged += 1;
        continue;
      }

      if (edit.type === "confirm") {
        if (cell.value === null) continue;
        revisions.push({
          keyName: target.key,
          locale: edit.locale,
          kind: "confirmed",
          after: cell.value,
        });
        cell.synced = true;
        cell.dirty = true;
        continue;
      }

      const value = normalize(edit.value);
      if (edit.draft) {
        const group = edit.draftGroup ?? cell.draftGroup ?? DEFAULT_DRAFT_GROUP;
        // A draft equal to the live text is no draft at all.
        const nextDraft = value === cell.value ? null : value;
        if (nextDraft === null && value === null && cell.value !== null) {
          return {
            ok: false,
            reason: "invalid",
            message: `${target.key} (${edit.locale}): a draft cannot clear a text. Clear the live text instead.`,
          };
        }
        if (
          nextDraft === cell.draftValue &&
          (nextDraft === null || group === cell.draftGroup)
        ) {
          continue;
        }
        revisions.push({
          keyName: target.key,
          locale: edit.locale,
          kind: "draft",
          before: cell.draftValue,
          after: nextDraft,
          draftGroup: nextDraft === null ? cell.draftGroup : group,
        });
        cell.draftValue = nextDraft;
        cell.draftGroup = nextDraft === null ? null : group;
        cell.dirty = true;
        summary.draftsChanged += 1;
        continue;
      }

      if (value === cell.value) continue;
      revisions.push({
        keyName: target.key,
        locale: edit.locale,
        kind: "value",
        before: cell.value,
        after: value,
      });
      // Filling, clearing or catching up a stale text does not make the other languages stale.
      if (
        cell.value !== null &&
        value !== null &&
        !target.staleAtLoad?.[edit.locale]
      )
        cell.contentChanged = true;
      cell.value = value;
      cell.synced = true;
      cell.dirty = true;
      summary.valuesChanged += 1;
      // The draft became live by hand, so it has nothing left to wait for.
      if (cell.draftValue !== null && cell.draftValue === value) {
        cell.draftValue = null;
        cell.draftGroup = null;
      }
    }

    if (revisions.length === 0) {
      return { ok: true, changeSet: null, summary };
    }

    const now = new Date();
    const userId = input.actor.userId;

    // Delete first: a batch may delete a key and create it again.
    if (deletedIds.length > 0) {
      await tx
        .delete(translationKey)
        .where(
          and(
            eq(translationKey.projectId, input.projectId),
            inArray(translationKey.id, deletedIds),
          ),
        );
    }

    // Insert new keys next, so their cells and revisions can point at them.
    const newKeys = [...state.values()].filter(
      (key) => key.isNew && !key.deleted,
    );
    if (newKeys.length > 0) {
      const inserted = await tx
        .insert(translationKey)
        .values(
          newKeys.map((key) => ({
            projectId: input.projectId,
            key: key.key,
            description: key.description,
          })),
        )
        .returning({ id: translationKey.id, key: translationKey.key });
      for (const row of inserted) {
        const target = state.get(row.key);
        if (target) target.id = row.id;
      }
    }

    const cellRows = [...state.values()]
      .filter((key) => !key.deleted && key.id !== null)
      .flatMap((key) =>
        [...key.cells]
          .filter(([, cell]) => cell.dirty)
          .map(([locale, cell]) => ({
            keyId: key.id as string,
            locale,
            value: cell.value,
            draftValue: cell.draftValue,
            draftGroup: cell.draftGroup,
            updatedAt: now,
            updatedById: userId,
            syncedAt: cell.synced ? now : cell.syncedAt,
            contentChangedAt: cell.contentChanged ? now : cell.contentChangedAt,
          })),
      );
    if (cellRows.length > 0) {
      await tx
        .insert(translation)
        .values(cellRows)
        .onConflictDoUpdate({
          target: [translation.keyId, translation.locale],
          set: {
            value: sql`excluded.value`,
            draftValue: sql`excluded.draft_value`,
            draftGroup: sql`excluded.draft_group`,
            updatedAt: sql`excluded.updated_at`,
            updatedById: sql`excluded.updated_by_id`,
            syncedAt: sql`excluded.synced_at`,
            contentChangedAt: sql`excluded.content_changed_at`,
          },
        });
    }

    for (const key of state.values()) {
      if (key.deleted || key.isNew || key.id === null) continue;
      const touched =
        key.dirty || [...key.cells.values()].some((cell) => cell.dirty);
      if (!touched) continue;
      await tx
        .update(translationKey)
        .set({ description: key.description, updatedAt: now })
        .where(eq(translationKey.id, key.id));
    }

    const number = locked.changeCount + 1;
    await tx
      .update(project)
      .set({ changeCount: number })
      .where(eq(project.id, input.projectId));
    const [created] = await tx
      .insert(changeSet)
      .values({
        projectId: input.projectId,
        number,
        message: message.data,
        source: input.actor.source,
        authorId: userId,
        tokenName: input.actor.tokenName ?? null,
        createdAt: now,
      })
      .returning({ id: changeSet.id, number: changeSet.number });
    if (!created) throw new Error("Change set insert returned nothing");

    // A deleted key's revisions keep only its name. History finds them by name.
    await tx.insert(revision).values(
      revisions.map((row) => {
        const key = state.get(row.keyName);
        return {
          ...row,
          keyId: key && !key.deleted ? key.id : null,
          changeSetId: created.id,
          projectId: input.projectId,
          createdAt: now,
        };
      }),
    );

    return { ok: true, changeSet: created, summary };
  });
}
