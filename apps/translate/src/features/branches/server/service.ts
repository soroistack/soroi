import type { MergeChoice, MergeItem } from "~/features/branches/branches";
import type { ChangeActor } from "~/features/translations/server/apply-changes";
import type { Edit } from "~/features/translations/translations";
import type { DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { isConflict, mergeItemId } from "~/features/branches/branches";
import {
  branch,
  branchKey,
  branchText,
} from "~/features/branches/server/schema";
import { project } from "~/features/projects/server/schema";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { failureMessage } from "~/features/translations/server/failure-message";
import {
  changeSet,
  translation,
  translationKey,
} from "~/features/translations/server/schema";
import { authUser as user } from "~/platform/auth-tables";

export async function findBranch(db: DbOrTx, projectId: string, name: string) {
  const [row] = await db
    .select()
    .from(branch)
    .where(and(eq(branch.projectId, projectId), eq(branch.name, name)));
  return row ?? null;
}

// Main's text now, per changed cell, so a list can count conflicts without a merge plan.
const mainValueSql = sql<string | null>`(
  select ${translation.value} from ${translation}
  join ${translationKey} on ${translationKey.id} = ${translation.keyId}
  where ${translationKey.projectId} = ${branch.projectId}
    and ${translationKey.key} = ${branchText.key}
    and ${translation.locale} = ${branchText.locale}
)`;

export async function listBranches(db: DbOrTx, projectId: string) {
  const rows = await db
    .select({
      id: branch.id,
      name: branch.name,
      createdAt: branch.createdAt,
      updatedAt: branch.updatedAt,
      mergedAt: branch.mergedAt,
      mergeChangeNumber: branch.mergeChangeNumber,
      createdBy: user.name,
    })
    .from(branch)
    .leftJoin(user, eq(user.id, branch.createdById))
    .where(eq(branch.projectId, projectId))
    .orderBy(sql`${branch.mergedAt} is not null`, desc(branch.updatedAt));
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);

  const texts = await db
    .select({
      branchId: branchText.branchId,
      texts: sql<number>`count(*)::int`,
      keys: sql<number>`count(distinct ${branchText.key})::int`,
      conflicts: sql<number>`count(*) filter (where ${mainValueSql} is distinct from ${branchText.baseValue} and ${mainValueSql} is distinct from ${branchText.value})::int`,
    })
    .from(branchText)
    .innerJoin(branch, eq(branch.id, branchText.branchId))
    .where(inArray(branchText.branchId, ids))
    .groupBy(branchText.branchId);
  const newKeys = await db
    .select({ branchId: branchKey.branchId, total: sql<number>`count(*)::int` })
    .from(branchKey)
    .where(inArray(branchKey.branchId, ids))
    .groupBy(branchKey.branchId);
  const changes = await db
    .select({ name: changeSet.branch, total: sql<number>`count(*)::int` })
    .from(changeSet)
    .where(
      and(
        eq(changeSet.projectId, projectId),
        inArray(
          changeSet.branch,
          rows.map((row) => row.name),
        ),
      ),
    )
    .groupBy(changeSet.branch);

  return rows.map((row) => {
    const counts = texts.find((item) => item.branchId === row.id);
    return {
      ...row,
      texts: counts?.texts ?? 0,
      keys: counts?.keys ?? 0,
      // Merged branches compare with a main that already has their texts, so they have none.
      conflicts: row.mergedAt ? 0 : (counts?.conflicts ?? 0),
      newKeys: newKeys.find((item) => item.branchId === row.id)?.total ?? 0,
      changes: changes.find((item) => item.name === row.name)?.total ?? 0,
    };
  });
}

export async function countOpenBranches(db: DbOrTx, projectIds: string[]) {
  if (projectIds.length === 0) return new Map<string, number>();
  const rows = await db
    .select({ projectId: branch.projectId, total: sql<number>`count(*)::int` })
    .from(branch)
    .where(and(inArray(branch.projectId, projectIds), isNull(branch.mergedAt)))
    .groupBy(branch.projectId);
  return new Map(rows.map((row) => [row.projectId, row.total]));
}

export async function createBranch(
  db: DbOrTx,
  input: { projectId: string; name: string; userId: string | null },
) {
  const [created] = await db
    .insert(branch)
    .values({
      projectId: input.projectId,
      name: input.name,
      createdById: input.userId,
    })
    .onConflictDoNothing()
    .returning({ id: branch.id, name: branch.name });
  return created
    ? { ok: true as const, branch: created }
    : { ok: false as const };
}

// Like `git branch -D`: the branch's texts go away. Its change sets stay in the history.
export async function deleteBranch(
  db: DbOrTx,
  projectId: string,
  name: string,
) {
  const deleted = await db
    .delete(branch)
    .where(and(eq(branch.projectId, projectId), eq(branch.name, name)))
    .returning({ id: branch.id });
  return deleted.length > 0;
}

export interface BranchOverlay {
  id: string;
  name: string;
  mergedAt: Date | null;
  // Keys added on the branch, with their notes.
  keys: Map<string, string>;
  // mergeItemId(key, locale) → the branch's text and main's text when the branch first changed it.
  texts: Map<string, { value: string | null; base: string | null }>;
}

// What the branch changed. The sheet, `translate pull` and the in-page editor lay it over main.
export async function loadBranchOverlay(
  db: DbOrTx,
  projectId: string,
  name: string,
): Promise<BranchOverlay | null> {
  const found = await findBranch(db, projectId, name);
  if (!found) return null;
  const keys = await db
    .select({ key: branchKey.key, description: branchKey.description })
    .from(branchKey)
    .where(eq(branchKey.branchId, found.id))
    .orderBy(asc(branchKey.key));
  const texts = await db
    .select()
    .from(branchText)
    .where(eq(branchText.branchId, found.id));
  return {
    id: found.id,
    name: found.name,
    mergedAt: found.mergedAt,
    keys: new Map(keys.map((row) => [row.key, row.description])),
    texts: new Map(
      texts.map((row) => [
        mergeItemId(row.key, row.locale),
        { value: row.value, base: row.baseValue },
      ]),
    ),
  };
}

// Compares every text the branch changed with main now. Reads only, so the merge dialog can show it.
export async function planMerge(db: DbOrTx, projectId: string, name: string) {
  const overlay = await loadBranchOverlay(db, projectId, name);
  if (!overlay) return null;
  const names = [
    ...new Set([
      ...overlay.keys.keys(),
      ...[...overlay.texts.keys()].map((id) => id.split("\u0000")[0] ?? ""),
    ]),
  ];
  const mainKeys = new Set<string>();
  const mainValues = new Map<string, string | null>();
  if (names.length > 0) {
    const rows = await db
      .select({
        key: translationKey.key,
        locale: translation.locale,
        value: translation.value,
      })
      .from(translationKey)
      .leftJoin(translation, eq(translation.keyId, translationKey.id))
      .where(
        and(
          eq(translationKey.projectId, projectId),
          inArray(translationKey.key, names),
        ),
      );
    for (const row of rows) {
      mainKeys.add(row.key);
      if (row.locale)
        mainValues.set(mergeItemId(row.key, row.locale), row.value);
    }
  }

  const items: MergeItem[] = [...overlay.texts]
    .map(([id, text]) => {
      const [key = "", locale = ""] = id.split("\u0000");
      const main = mainValues.get(id) ?? null;
      const deleted = !mainKeys.has(key) && !overlay.keys.has(key);
      const status: MergeItem["status"] = deleted
        ? "deleted"
        : main === text.value
          ? "same"
          : main !== text.base
            ? "conflict"
            : "clean";
      return { key, locale, base: text.base, branch: text.value, main, status };
    })
    .sort(
      (a, b) => a.key.localeCompare(b.key) || a.locale.localeCompare(b.locale),
    );

  return {
    branch: {
      name: overlay.name,
      mergedAt: overlay.mergedAt,
    },
    newKeys: [...overlay.keys].map(([key, description]) => ({
      key,
      description,
      onMain: mainKeys.has(key),
    })),
    items,
  };
}

export type MergeResult =
  | { ok: true; changeNumber: number | null; texts: number; keys: number }
  | { ok: false; message: string; conflicts?: MergeItem[] };

// Writes the branch into main as one change set, through applyChanges, then closes the branch.
// Every conflict needs a choice: keep the branch's text or main's.
export async function mergeBranch(
  db: DbOrTx,
  input: {
    projectId: string;
    branch: string;
    actor: ChangeActor;
    message?: string;
    choices?: Record<string, MergeChoice>;
  },
): Promise<MergeResult> {
  return db.transaction(async (tx) => {
    // Locks the project first, so main does not change between the plan and the write.
    await tx
      .select({ id: project.id })
      .from(project)
      .where(eq(project.id, input.projectId))
      .for("update");
    const plan = await planMerge(tx, input.projectId, input.branch);
    if (!plan)
      return { ok: false, message: `Branch "${input.branch}" does not exist.` };
    if (plan.branch.mergedAt)
      return {
        ok: false,
        message: `Branch "${input.branch}" is merged already.`,
      };

    const choices = input.choices ?? {};
    const open = plan.items.filter(
      (item) =>
        isConflict(item) && !choices[mergeItemId(item.key, item.locale)],
    );
    if (open.length > 0) {
      return {
        ok: false,
        message: `${open.length} ${open.length === 1 ? "text conflicts" : "texts conflict"} with main. Pick the branch's or main's text for each.`,
        conflicts: open,
      };
    }

    const edits: Edit[] = [];
    for (const item of plan.newKeys) {
      if (!item.onMain)
        edits.push({
          type: "createKey",
          key: item.key,
          description: item.description,
        });
    }
    let texts = 0;
    for (const item of plan.items) {
      if (item.status === "same") continue;
      const choice = isConflict(item)
        ? choices[mergeItemId(item.key, item.locale)]
        : "branch";
      if (choice === "main") continue;
      texts += 1;
      edits.push({
        type: "set",
        key: item.key,
        locale: item.locale,
        value: item.branch,
      });
    }

    let changeNumber: number | null = null;
    if (edits.length > 0) {
      const result = await applyChanges(
        tx,
        {
          projectId: input.projectId,
          actor: input.actor,
          message: input.message?.trim() || `Merged branch ${input.branch}`,
          edits,
        },
        { createMissingKeys: true, mergedBranch: input.branch },
      );
      if (!result.ok) return { ok: false, message: failureMessage(result) };
      changeNumber = result.changeSet?.number ?? null;
    }
    await tx
      .update(branch)
      .set({
        mergedAt: new Date(),
        mergedById: input.actor.userId,
        mergeChangeNumber: changeNumber,
      })
      .where(
        and(
          eq(branch.projectId, input.projectId),
          eq(branch.name, input.branch),
        ),
      );
    return {
      ok: true,
      changeNumber,
      texts,
      keys: edits.filter((edit) => edit.type === "createKey").length,
    };
  });
}
