import type { UpsertKey, UpsertResponse } from "~/features/sync/sync-format";
import type { ChangeActor } from "~/features/translations/server/apply-changes";
import type { Edit } from "~/features/translations/translations";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
import { loadBranchOverlay } from "~/features/branches/server/service";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { failureMessage } from "~/features/translations/server/failure-message";
import {
  translation,
  translationKey,
} from "~/features/translations/server/schema";

export type UpsertResult =
  | { ok: true; response: UpsertResponse }
  | { ok: false; message: string };

export interface UpsertPlan {
  edits: Edit[];
  conflicts: UpsertResponse["conflicts"];
  keysCreated: number;
  // Cells that are empty in the app now.
  textsFilled: number;
  // Cells whose text differs, written only with `overwrite`.
  textsReplaced: number;
}

// Without `overwrite`, it only adds keys and fills empty cells, because the app is the source of truth.
// Texts that differ come back as conflicts. Reads only, so the web import can show it as a preview.
// With a branch, it compares with the branch's texts laid over main.
export async function planUpsert(
  db: DbOrTx,
  input: {
    projectId: string;
    keys: UpsertKey[];
    overwrite: boolean;
    branch?: string | null;
  },
): Promise<UpsertPlan> {
  const names = [...new Set(input.keys.map((key) => key.key))];
  const current = new Map<
    string,
    { description: string; values: Map<string, string | null> }
  >();
  if (names.length > 0) {
    const rows = await db
      .select({
        key: translationKey.key,
        description: translationKey.description,
        locale: translation.locale,
        value: translation.value,
      })
      .from(translationKey)
      .leftJoin(translation, eq(translation.keyId, translationKey.id))
      .where(
        and(
          eq(translationKey.projectId, input.projectId),
          inArray(translationKey.key, names),
        ),
      );
    for (const row of rows) {
      const entry = current.get(row.key) ?? {
        description: row.description,
        values: new Map(),
      };
      current.set(row.key, entry);
      if (row.locale) entry.values.set(row.locale, row.value);
    }
  }
  const overlay = input.branch
    ? await loadBranchOverlay(db, input.projectId, input.branch)
    : null;
  if (overlay) {
    for (const name of names) {
      const description = overlay.keys.get(name);
      if (description !== undefined && !current.has(name))
        current.set(name, { description, values: new Map() });
    }
    for (const [id, text] of overlay.texts) {
      const [key = "", locale = ""] = id.split("\u0000");
      current.get(key)?.values.set(locale, text.value);
    }
  }

  const plan: UpsertPlan = {
    edits: [],
    conflicts: [],
    keysCreated: 0,
    textsFilled: 0,
    textsReplaced: 0,
  };
  for (const item of input.keys) {
    const existing = current.get(item.key);
    if (!existing) {
      plan.keysCreated++;
      plan.edits.push({
        type: "createKey",
        key: item.key,
        description: item.description ?? "",
      });
    } else if (
      item.description !== undefined &&
      item.description !== existing.description &&
      // A branch cannot change notes of main's keys.
      (!overlay || overlay.keys.has(item.key))
    ) {
      if (input.overwrite || !existing.description) {
        plan.edits.push({
          type: "describe",
          key: item.key,
          description: item.description,
        });
      }
    }
    for (const [locale, value] of Object.entries(item.values ?? {})) {
      const remote = existing?.values.get(locale) ?? null;
      if (remote === (value === "" ? null : value)) continue;
      if (remote !== null && !input.overwrite) {
        plan.conflicts.push({ key: item.key, locale, local: value, remote });
        continue;
      }
      if (remote === null) plan.textsFilled++;
      else plan.textsReplaced++;
      plan.edits.push({ type: "set", key: item.key, locale, value });
    }
  }
  return plan;
}

// Used by `translate push`, MCP and the web import. With a branch, the texts go to that branch.
export async function upsertTexts(
  db: DbOrTx,
  input: {
    projectId: string;
    actor: ChangeActor;
    message?: string;
    keys: UpsertKey[];
    overwrite: boolean;
    branch?: string | null;
  },
): Promise<UpsertResult> {
  const plan = await planUpsert(db, input);
  const conflicts = plan.conflicts;
  if (plan.edits.length === 0) {
    return {
      ok: true,
      response: {
        changeNumber: null,
        keysCreated: 0,
        valuesChanged: 0,
        conflicts,
      },
    };
  }

  const change = {
    projectId: input.projectId,
    actor: input.actor,
    message: input.message,
    edits: plan.edits,
  };
  const result = input.branch
    ? await applyBranchChanges(
        db,
        { ...change, branch: input.branch },
        { createMissingKeys: true },
      )
    : await applyChanges(db, change, { createMissingKeys: true });
  if (!result.ok) return { ok: false, message: failureMessage(result) };
  return {
    ok: true,
    response: {
      changeNumber: result.changeSet?.number ?? null,
      keysCreated: result.summary.keysCreated,
      valuesChanged: result.summary.valuesChanged,
      conflicts,
    },
  };
}
