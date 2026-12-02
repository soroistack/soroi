import type {
  ApplyOptions,
  ApplyResult,
  ApplySummary,
  ChangeActor,
} from "~/features/translations/server/apply-changes";
import type { Edit } from "~/features/translations/translations";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import {
  branch,
  branchKey,
  branchText,
} from "~/features/branches/server/schema";
import { project, projectLocale } from "~/features/projects/server/schema";
import {
  changeSet,
  revision,
  translation,
  translationKey,
} from "~/features/translations/server/schema";
import {
  editSchema,
  findNestingConflict,
  defaultMessage,
  messageSchema,
} from "~/features/translations/translations";

export type BranchApplyResult =
  | ApplyResult
  | { ok: false; reason: "unknown_branch" | "merged"; branch: string };

type RevisionRow = Omit<
  typeof revision.$inferInsert,
  "changeSetId" | "projectId"
>;

interface BranchCell {
  value: string | null;
  base: string | null;
  fork: string | null;
}

export interface BranchApplyOptions extends ApplyOptions {
  // Cell id → new base texts for cells the branch keeps. A merge from main or the parent moves them.
  rebase?: Map<string, { base?: string | null; fork?: string | null }>;
}

function normalize(value: string | null) {
  return value === "" ? null : value;
}

function invalid(message: string) {
  return { ok: false as const, reason: "invalid" as const, message };
}

// The write path for a branch. Main's tables stay as they are: the branch keeps its own texts and keys
// until a merge. Every write is a change set with the branch's name, so the history shows it.
export async function applyBranchChanges(
  db: DbOrTx,
  input: {
    projectId: string;
    branch: string;
    actor: ChangeActor;
    message?: string;
    edits: Edit[];
  },
  options: BranchApplyOptions = {},
): Promise<BranchApplyResult> {
  const message = messageSchema.safeParse(input.message);
  if (!message.success) {
    return invalid(message.error.issues[0]?.message ?? "Write a message.");
  }
  const parsed = editSchema.array().max(5000).safeParse(input.edits);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return invalid(
      `${issue?.path.join(".") ?? ""}: ${issue?.message ?? "Invalid edit."}`,
    );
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

    const [found] = await tx
      .select({ id: branch.id, mergedAt: branch.mergedAt })
      .from(branch)
      .where(
        and(
          eq(branch.projectId, input.projectId),
          eq(branch.name, input.branch),
        ),
      );
    if (!found)
      return { ok: false, reason: "unknown_branch", branch: input.branch };
    if (found.mergedAt)
      return { ok: false, reason: "merged", branch: input.branch };
    const branchId = found.id;

    const locales = new Set(
      (
        await tx
          .select({ code: projectLocale.code })
          .from(projectLocale)
          .where(eq(projectLocale.projectId, input.projectId))
      ).map((row) => row.code),
    );
    const mainKeys = new Map(
      (
        await tx
          .select({ id: translationKey.id, key: translationKey.key })
          .from(translationKey)
          .where(eq(translationKey.projectId, input.projectId))
      ).map((row) => [row.key, row.id]),
    );
    const branchKeys = new Map(
      (
        await tx
          .select({ key: branchKey.key, description: branchKey.description })
          .from(branchKey)
          .where(eq(branchKey.branchId, branchId))
      ).map((row) => [row.key, row.description]),
    );
    const keyNames = new Set([...mainKeys.keys(), ...branchKeys.keys()]);

    const touched = [
      ...new Set([
        ...edits.map((edit) => edit.key),
        ...[...(options.rebase?.keys() ?? [])].map(
          (id) => id.split("\u0000")[0] ?? "",
        ),
      ]),
    ];
    const mainValues = new Map<string, string | null>();
    const touchedIds = touched.flatMap((key) => mainKeys.get(key) ?? []);
    if (touchedIds.length > 0) {
      const rows = await tx
        .select({
          key: translationKey.key,
          locale: translation.locale,
          value: translation.value,
        })
        .from(translation)
        .innerJoin(translationKey, eq(translationKey.id, translation.keyId))
        .where(inArray(translation.keyId, touchedIds));
      for (const row of rows)
        mainValues.set(`${row.key}\u0000${row.locale}`, row.value);
    }
    const cells = new Map<string, BranchCell>();
    if (touched.length > 0) {
      const rows = await tx
        .select()
        .from(branchText)
        .where(
          and(
            eq(branchText.branchId, branchId),
            inArray(branchText.key, touched),
          ),
        );
      for (const row of rows)
        cells.set(`${row.key}\u0000${row.locale}`, {
          value: row.value,
          base: row.baseValue,
          fork: row.forkValue,
        });
    }

    const revisions: RevisionRow[] = [];
    const summary: ApplySummary = {
      keysCreated: 0,
      keysDeleted: 0,
      valuesChanged: 0,
    };
    const createdKeys = new Map<string, string>();
    const describedKeys = new Map<string, string>();
    const deletedKeys = new Set<string>();
    // Cell id → the branch's text after this change set, or "drop" when the cell shows main's text again.
    const writes = new Map<string, BranchCell | "drop">();

    function exists(key: string) {
      return keyNames.has(key);
    }

    function createKey(key: string, description: string) {
      const other = findNestingConflict(key, keyNames);
      if (other)
        return {
          ok: false as const,
          reason: "nesting_conflict" as const,
          key,
          other,
        };
      keyNames.add(key);
      branchKeys.set(key, description);
      createdKeys.set(key, description);
      deletedKeys.delete(key);
      summary.keysCreated += 1;
      revisions.push({
        keyName: key,
        kind: "key_created",
        after: description || null,
      });
      return null;
    }

    function currentCell(id: string) {
      const written = writes.get(id);
      if (written === "drop") return undefined;
      return written ?? cells.get(id);
    }

    for (const edit of edits) {
      if ("locale" in edit && !locales.has(edit.locale)) {
        return { ok: false, reason: "unknown_locale", locale: edit.locale };
      }
      if (edit.type === "createKey") {
        if (exists(edit.key)) {
          if (options.createMissingKeys) continue;
          return { ok: false, reason: "key_exists", key: edit.key };
        }
        const failure = createKey(edit.key, edit.description);
        if (failure) return failure;
        continue;
      }
      // A revert drops the branch's text even when main deleted the key since.
      if (!exists(edit.key) && edit.type !== "revert") {
        if (!options.createMissingKeys)
          return { ok: false, reason: "unknown_key", key: edit.key };
        const failure = createKey(edit.key, "");
        if (failure) return failure;
      }
      const onMain = mainKeys.has(edit.key);

      if (edit.type === "deleteKey") {
        if (onMain)
          return invalid(
            `${edit.key} is on main. Delete it on main, so every branch sees it go.`,
          );
        const values: Record<string, string | null> = {};
        for (const locale of locales) {
          const id = `${edit.key}\u0000${locale}`;
          const cell = currentCell(id);
          if (cell) values[locale] = cell.value;
          writes.set(id, "drop");
        }
        keyNames.delete(edit.key);
        branchKeys.delete(edit.key);
        createdKeys.delete(edit.key);
        deletedKeys.add(edit.key);
        summary.keysDeleted += 1;
        revisions.push({
          keyName: edit.key,
          kind: "key_deleted",
          before: JSON.stringify(values),
        });
        continue;
      }
      if (edit.type === "describe") {
        if (onMain)
          return invalid(`${edit.key} is on main. Change its note on main.`);
        const before = branchKeys.get(edit.key) ?? "";
        if (before === edit.description) continue;
        branchKeys.set(edit.key, edit.description);
        describedKeys.set(edit.key, edit.description);
        revisions.push({
          keyName: edit.key,
          kind: "description",
          before: before || null,
          after: edit.description || null,
        });
        continue;
      }
      if (edit.type === "confirm") {
        return invalid("Check texts against each other on main.");
      }

      const id = `${edit.key}\u0000${edit.locale}`;
      const main = mainValues.get(id) ?? null;
      const cell = currentCell(id);
      const shown = cell ? cell.value : main;

      if (edit.type === "revert") {
        if (!cell) continue;
        writes.set(id, "drop");
        revisions.push({
          keyName: edit.key,
          locale: edit.locale,
          kind: "reverted",
          before: cell.value,
          after: main,
        });
        continue;
      }

      const value = normalize(edit.value);
      if (value === shown) continue;
      revisions.push({
        keyName: edit.key,
        locale: edit.locale,
        kind: "value",
        before: shown,
        after: value,
      });
      summary.valuesChanged += 1;
      // Back to main's text: the branch has no change left on this cell. Branch-only keys keep theirs.
      if (value === main && onMain) writes.set(id, "drop");
      else
        writes.set(id, {
          value,
          base: cell ? cell.base : main,
          fork: cell ? cell.fork : shown,
        });
    }

    for (const [id, next] of options.rebase ?? []) {
      const written = writes.get(id);
      const cell = written === undefined ? cells.get(id) : written;
      if (!cell || cell === "drop") continue;
      writes.set(id, {
        ...cell,
        base: next.base === undefined ? cell.base : next.base,
        fork: next.fork === undefined ? cell.fork : next.fork,
      });
    }

    // A merge leaves a change set even when it changes no text, so the tree shows it.
    if (revisions.length === 0 && !options.mergedBranch) {
      return { ok: true, changeSet: null, summary };
    }

    const now = new Date();
    const userId = input.actor.userId;

    if (deletedKeys.size > 0) {
      await tx
        .delete(branchKey)
        .where(
          and(
            eq(branchKey.branchId, branchId),
            inArray(branchKey.key, [...deletedKeys]),
          ),
        );
    }
    if (createdKeys.size > 0) {
      await tx
        .insert(branchKey)
        .values(
          [...createdKeys].map(([key, description]) => ({
            branchId,
            key,
            description,
            createdAt: now,
          })),
        )
        .onConflictDoNothing();
    }
    for (const [key, description] of describedKeys) {
      if (createdKeys.has(key) || deletedKeys.has(key)) continue;
      await tx
        .update(branchKey)
        .set({ description })
        .where(and(eq(branchKey.branchId, branchId), eq(branchKey.key, key)));
    }
    for (const [id, cell] of writes) {
      const [key = "", locale = ""] = id.split("\u0000");
      if (cell === "drop") {
        await tx
          .delete(branchText)
          .where(
            and(
              eq(branchText.branchId, branchId),
              eq(branchText.key, key),
              eq(branchText.locale, locale),
            ),
          );
        continue;
      }
      await tx
        .insert(branchText)
        .values({
          branchId,
          key,
          locale,
          value: cell.value,
          baseValue: cell.base,
          forkValue: cell.fork,
          updatedAt: now,
          updatedById: userId,
        })
        .onConflictDoUpdate({
          target: [branchText.branchId, branchText.key, branchText.locale],
          set: {
            value: cell.value,
            baseValue: cell.base,
            forkValue: cell.fork,
            updatedAt: now,
            updatedById: userId,
          },
        });
    }
    await tx
      .update(branch)
      .set({ updatedAt: now })
      .where(eq(branch.id, branchId));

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
        message: message.data || defaultMessage(edits),
        source: input.actor.source,
        authorId: userId,
        tokenName: input.actor.tokenName ?? null,
        branch: input.branch,
        mergedBranch: options.mergedBranch ?? null,
        createdAt: now,
      })
      .returning({ id: changeSet.id, number: changeSet.number });
    if (!created) throw new Error("Change set insert returned nothing");

    if (revisions.length > 0)
      await tx.insert(revision).values(
        revisions.map((row) => ({
          ...row,
          keyId: mainKeys.get(row.keyName) ?? null,
          changeSetId: created.id,
          projectId: input.projectId,
          createdAt: now,
        })),
      );

    return { ok: true, changeSet: created, summary };
  });
}
