import type { UpsertKey, UpsertResponse } from "~/features/sync/sync-format";
import type { ChangeActor } from "~/features/translations/server/apply-changes";
import type { Edit } from "~/features/translations/translations";
import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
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
  draftsChanged: number;
}

// Without `overwrite`, it only adds keys and fills empty cells, because the app is the source of truth.
// Texts that differ come back as conflicts. Reads only, so the web import can show it as a preview.
export async function planUpsert(
  db: DbOrTx,
  input: { projectId: string; keys: UpsertKey[]; overwrite: boolean },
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

  const plan: UpsertPlan = {
    edits: [],
    conflicts: [],
    keysCreated: 0,
    textsFilled: 0,
    textsReplaced: 0,
    draftsChanged: 0,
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
      item.description !== existing.description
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
    for (const [locale, value] of Object.entries(item.drafts ?? {})) {
      plan.draftsChanged++;
      plan.edits.push({
        type: "set",
        key: item.key,
        locale,
        value,
        draft: true,
      });
    }
  }
  return plan;
}

// Used by `translate push`, MCP and the web import.
export async function upsertTexts(
  db: DbOrTx,
  input: {
    projectId: string;
    actor: ChangeActor;
    message: string;
    keys: UpsertKey[];
    overwrite: boolean;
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
        draftsChanged: 0,
        conflicts,
      },
    };
  }

  const result = await applyChanges(
    db,
    {
      projectId: input.projectId,
      actor: input.actor,
      message: input.message,
      edits: plan.edits,
    },
    { createMissingKeys: true },
  );
  if (!result.ok) return { ok: false, message: failureMessage(result) };
  return {
    ok: true,
    response: {
      changeNumber: result.changeSet?.number ?? null,
      keysCreated: result.summary.keysCreated,
      valuesChanged: result.summary.valuesChanged,
      draftsChanged: result.summary.draftsChanged,
      conflicts,
    },
  };
}
