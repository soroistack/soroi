import type { MergeChoice, MergeItem } from "~/features/branches/branches";
import type { ChangeActor } from "~/features/translations/server/apply-changes";
import type { Edit } from "~/features/translations/translations";
import type { DbOrTx } from "~/platform/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  branchOrNull,
  isConflict,
  MAIN_BRANCH,
  mergeItemId,
} from "~/features/branches/branches";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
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

export async function listBranches(db: DbOrTx, projectId: string) {
  const rows = await db
    .select({
      id: branch.id,
      name: branch.name,
      parentName: branch.parentName,
      forkChangeNumber: branch.forkChangeNumber,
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
    })
    .from(branchText)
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
  // Conflicts with the parent, where the branch goes next. Merged branches have none.
  const conflicts = new Map<string, number>();
  for (const row of rows) {
    if (row.mergedAt) continue;
    const plan = await planMerge(db, projectId, row.name, row.parentName);
    if (plan.ok) conflicts.set(row.name, plan.items.filter(isConflict).length);
  }

  return rows.map((row) => {
    const counts = texts.find((item) => item.branchId === row.id);
    return {
      ...row,
      texts: counts?.texts ?? 0,
      keys: counts?.keys ?? 0,
      conflicts: conflicts.get(row.name) ?? 0,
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

export type CreateBranchResult =
  | { ok: true; branch: { id: string; name: string } }
  | { ok: false; message: string };

// Like `git branch <name> <from>`: the new branch starts with every change of its parent.
export async function createBranch(
  db: DbOrTx,
  input: {
    projectId: string;
    name: string;
    userId: string | null;
    from?: string | null;
  },
): Promise<CreateBranchResult> {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ changeCount: project.changeCount })
      .from(project)
      .where(eq(project.id, input.projectId))
      .for("update");
    if (!locked) throw new Error(`Project ${input.projectId} not found`);
    const parentName = branchOrNull(input.from);
    const parent = parentName
      ? await loadBranchOverlay(tx, input.projectId, parentName)
      : null;
    if (parentName && !parent)
      return { ok: false, message: `Branch "${parentName}" does not exist.` };
    if (parent?.mergedAt)
      return {
        ok: false,
        message: `Branch "${parentName}" is merged. Start from main.`,
      };

    const [created] = await tx
      .insert(branch)
      .values({
        projectId: input.projectId,
        name: input.name,
        parentName,
        forkChangeNumber: locked.changeCount,
        createdById: input.userId,
      })
      .onConflictDoNothing()
      .returning({ id: branch.id, name: branch.name });
    if (!created)
      return { ok: false, message: `Branch "${input.name}" already exists.` };

    if (parent && parent.keys.size > 0)
      await tx.insert(branchKey).values(
        [...parent.keys].map(([key, description]) => ({
          branchId: created.id,
          key,
          description,
        })),
      );
    if (parent && parent.texts.size > 0)
      await tx.insert(branchText).values(
        [...parent.texts].map(([id, text]) => {
          const [key = "", locale = ""] = id.split("\u0000");
          // Main's base stays for a later merge into main. The parent's text is the fork point.
          return {
            branchId: created.id,
            key,
            locale,
            value: text.value,
            baseValue: text.base,
            forkValue: text.value,
            updatedById: input.userId,
          };
        }),
      );
    return { ok: true, branch: created };
  });
}

// Like `git branch -D`: the branch's texts go away. Its change sets stay in the history.
// Branches made from it now count its parent as theirs.
export async function deleteBranch(
  db: DbOrTx,
  projectId: string,
  name: string,
) {
  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(branch)
      .where(and(eq(branch.projectId, projectId), eq(branch.name, name)))
      .returning({ parentName: branch.parentName });
    const [row] = deleted;
    if (!row) return false;
    await tx
      .update(branch)
      .set({ parentName: row.parentName })
      .where(and(eq(branch.projectId, projectId), eq(branch.parentName, name)));
    return true;
  });
}

export interface BranchOverlay {
  id: string;
  name: string;
  parentName: string | null;
  mergedAt: Date | null;
  // Keys added on the branch, with their notes.
  keys: Map<string, string>;
  // mergeItemId(key, locale) → the branch's text, main's text and the parent's text where it changed it.
  texts: Map<
    string,
    { value: string | null; base: string | null; fork: string | null }
  >;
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
    parentName: found.parentName,
    mergedAt: found.mergedAt,
    keys: new Map(keys.map((row) => [row.key, row.description])),
    texts: new Map(
      texts.map((row) => [
        mergeItemId(row.key, row.locale),
        { value: row.value, base: row.baseValue, fork: row.forkValue },
      ]),
    ),
  };
}

async function loadMain(db: DbOrTx, projectId: string, names: string[]) {
  const keys = new Set<string>();
  const values = new Map<string, string | null>();
  if (names.length === 0) return { keys, values };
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
    keys.add(row.key);
    if (row.locale) values.set(mergeItemId(row.key, row.locale), row.value);
  }
  return { keys, values };
}

function keyOf(id: string) {
  return id.split("\u0000")[0] ?? "";
}

function byKey(a: MergeItem, b: MergeItem) {
  return a.key.localeCompare(b.key) || a.locale.localeCompare(b.locale);
}

export type MergePlan = {
  ok: true;
  source: string;
  target: string;
  // The source when it is a branch, so its page can show it.
  branch: { name: string; parentName: string | null; mergedAt: Date | null };
  newKeys: { key: string; description: string; onTarget: boolean }[];
  items: MergeItem[];
};

// Compares what a merge of `source` into `target` would write. Reads only, so the merge dialog can show it.
// Either side may be main (null or "main"). A merge from main settles where a branch and main differ.
export async function planMerge(
  db: DbOrTx,
  projectId: string,
  sourceName: string | null,
  targetName: string | null,
): Promise<MergePlan | { ok: false; message: string }> {
  const sourceRef = branchOrNull(sourceName);
  const targetRef = branchOrNull(targetName);
  if (sourceRef === targetRef)
    return { ok: false, message: "Pick two different branches." };
  const source = sourceRef
    ? await loadBranchOverlay(db, projectId, sourceRef)
    : null;
  if (sourceRef && !source)
    return { ok: false, message: `Branch "${sourceRef}" does not exist.` };
  const target = targetRef
    ? await loadBranchOverlay(db, projectId, targetRef)
    : null;
  if (targetRef && !target)
    return { ok: false, message: `Branch "${targetRef}" does not exist.` };
  const names = [
    ...new Set([
      ...(source?.keys.keys() ?? []),
      ...[...(source ?? target)!.texts.keys()].map(keyOf),
    ]),
  ];
  const main = await loadMain(db, projectId, names);

  const meta = {
    ok: true as const,
    source: sourceRef ?? MAIN_BRANCH,
    target: targetRef ?? MAIN_BRANCH,
  };

  // From main into a branch: every text the branch changed where main moved on since.
  if (!source) {
    const into = target!;
    const items: MergeItem[] = [];
    for (const [id, text] of into.texts) {
      const key = keyOf(id);
      if (into.keys.has(key)) continue;
      const locale = id.split("\u0000")[1] ?? "";
      const now = main.values.get(id) ?? null;
      if (!main.keys.has(key)) {
        items.push({
          key,
          locale,
          base: text.base,
          source: null,
          target: text.value,
          status: "deleted",
        });
        continue;
      }
      if (now === text.base) continue;
      const status: MergeItem["status"] =
        now === text.value
          ? "same"
          : text.value === text.base
            ? "clean"
            : "conflict";
      items.push({
        key,
        locale,
        base: text.base,
        source: now,
        target: text.value,
        status,
      });
    }
    return {
      ...meta,
      branch: {
        name: into.name,
        parentName: into.parentName,
        mergedAt: into.mergedAt,
      },
      newKeys: [],
      items: items.sort(byKey),
    };
  }

  // Into the parent, or a branch with the same parent, the fork point is the base. Else main's text is.
  const forkBase =
    targetRef === source.parentName ||
    (target !== null && target.parentName === source.parentName);
  const items: MergeItem[] = [...source.texts]
    .map(([id, text]) => {
      const key = keyOf(id);
      const locale = id.split("\u0000")[1] ?? "";
      const own = target?.texts.get(id);
      const now = own ? own.value : (main.values.get(id) ?? null);
      const base = forkBase ? text.fork : text.base;
      const exists =
        main.keys.has(key) || source.keys.has(key) || !!target?.keys.has(key);
      const status: MergeItem["status"] = !exists
        ? "deleted"
        : now === text.value
          ? "same"
          : now !== base
            ? "conflict"
            : "clean";
      return { key, locale, base, source: text.value, target: now, status };
    })
    .sort(byKey);

  return {
    ...meta,
    branch: {
      name: source.name,
      parentName: source.parentName,
      mergedAt: source.mergedAt,
    },
    newKeys: [...source.keys].map(([key, description]) => ({
      key,
      description,
      onTarget: main.keys.has(key) || !!target?.keys.has(key),
    })),
    items,
  };
}

export type MergeResult =
  | {
      ok: true;
      changeNumber: number | null;
      texts: number;
      keys: number;
      // True when the source closed: a branch merged into main takes no more writes.
      closed: boolean;
    }
  | { ok: false; message: string; conflicts?: MergeItem[] };

// Merges `source` into `target` as one change set. Either side may be main.
// Every conflict needs a choice. A branch merged into main closes; one merged into a branch stays open.
export async function mergeBranch(
  db: DbOrTx,
  input: {
    projectId: string;
    source: string | null;
    target: string | null;
    actor: ChangeActor;
    message?: string;
    choices?: Record<string, MergeChoice>;
  },
): Promise<MergeResult> {
  return db.transaction(async (tx) => {
    // Locks the project first, so neither side changes between the plan and the write.
    await tx
      .select({ id: project.id })
      .from(project)
      .where(eq(project.id, input.projectId))
      .for("update");
    const plan = await planMerge(
      tx,
      input.projectId,
      input.source,
      input.target,
    );
    if (!plan.ok) return plan;
    if (plan.branch.mergedAt)
      return {
        ok: false,
        message: `Branch "${plan.branch.name}" is merged into main already.`,
      };

    const choices = input.choices ?? {};
    const open = plan.items.filter(
      (item) =>
        isConflict(item) && !choices[mergeItemId(item.key, item.locale)],
    );
    if (open.length > 0) {
      return {
        ok: false,
        message: `${open.length} ${open.length === 1 ? "text conflicts" : "texts conflict"} with ${plan.target}. Pick ${plan.source}'s or ${plan.target}'s text for each.`,
        conflicts: open,
      };
    }
    function choiceOf(item: MergeItem): MergeChoice {
      return isConflict(item)
        ? (choices[mergeItemId(item.key, item.locale)] ?? "target")
        : "source";
    }
    const message =
      input.message?.trim() || `Merged ${plan.source} into ${plan.target}`;
    const sourceRef = branchOrNull(input.source);
    const targetRef = branchOrNull(input.target);

    // Main into a branch: main's text replaces the branch's change, or the branch keeps it on main's new base.
    if (!sourceRef) {
      const edits: Edit[] = [];
      const rebase = new Map<
        string,
        { base?: string | null; fork?: string | null }
      >();
      let texts = 0;
      for (const item of plan.items) {
        const id = mergeItemId(item.key, item.locale);
        if (item.status === "same" || choiceOf(item) === "source") {
          if (item.status !== "same") texts += 1;
          edits.push({ type: "revert", key: item.key, locale: item.locale });
        } else if (item.status === "deleted") {
          edits.push({
            type: "set",
            key: item.key,
            locale: item.locale,
            value: item.target,
          });
        } else {
          rebase.set(
            id,
            plan.branch.parentName
              ? { base: item.source }
              : { base: item.source, fork: item.source },
          );
        }
      }
      const result = await applyBranchChanges(
        tx,
        {
          projectId: input.projectId,
          branch: targetRef!,
          actor: input.actor,
          message,
          edits,
        },
        { createMissingKeys: true, mergedBranch: MAIN_BRANCH, rebase },
      );
      if (!result.ok) return { ok: false, message: failureMessage(result) };
      return {
        ok: true,
        changeNumber: result.changeSet?.number ?? null,
        texts,
        keys: result.summary.keysCreated,
        closed: false,
      };
    }

    const edits: Edit[] = [];
    for (const item of plan.newKeys) {
      if (!item.onTarget)
        edits.push({
          type: "createKey",
          key: item.key,
          description: item.description,
        });
    }
    let texts = 0;
    for (const item of plan.items) {
      if (item.status === "same" || choiceOf(item) === "target") continue;
      texts += 1;
      edits.push({
        type: "set",
        key: item.key,
        locale: item.locale,
        value: item.source,
      });
    }
    const keys = edits.filter((edit) => edit.type === "createKey").length;

    if (targetRef) {
      const result = await applyBranchChanges(
        tx,
        {
          projectId: input.projectId,
          branch: targetRef,
          actor: input.actor,
          message,
          edits,
        },
        { createMissingKeys: true, mergedBranch: sourceRef },
      );
      if (!result.ok) return { ok: false, message: failureMessage(result) };
      return {
        ok: true,
        changeNumber: result.changeSet?.number ?? null,
        texts,
        keys,
        closed: false,
      };
    }

    let changeNumber: number | null = null;
    if (edits.length > 0) {
      const result = await applyChanges(
        tx,
        { projectId: input.projectId, actor: input.actor, message, edits },
        { createMissingKeys: true, mergedBranch: sourceRef },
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
        and(eq(branch.projectId, input.projectId), eq(branch.name, sourceRef)),
      );
    return { ok: true, changeNumber, texts, keys, closed: true };
  });
}
