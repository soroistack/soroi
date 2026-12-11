import type { UpsertKey } from "~/features/sync/sync-format";
import { z } from "zod/v4";
import { branchOrNull } from "~/features/branches/branches";
import { planUpsert, upsertTexts } from "~/features/sync/server/upsert-texts";
import { createTRPCRouter, projectProcedure, trpcError } from "~/platform/trpc";

// Matches the cap in applyChanges.
const MAX_EDITS = 5000;

const importInput = z.object({
  files: z
    .array(
      z.object({
        locale: z.string(),
        values: z.record(z.string().min(1).max(300), z.string().max(20000)),
      }),
    )
    .min(1)
    .max(20),
  overwrite: z.boolean(),
  // "main", "" and undefined all mean main.
  branch: z.string().max(60).optional(),
});

// Empty texts in a file mean "not translated yet", so they never clear a cell.
function toUpsertKeys(
  files: z.infer<typeof importInput>["files"],
  locales: string[],
) {
  const keys = new Map<string, UpsertKey>();
  for (const file of files) {
    if (!locales.includes(file.locale)) {
      throw trpcError(
        "BAD_REQUEST",
        `The project has no language "${file.locale}". Add it first.`,
      );
    }
    for (const [key, value] of Object.entries(file.values)) {
      if (value === "") continue;
      const entry = keys.get(key) ?? { key, values: {} };
      entry.values = { ...entry.values, [file.locale]: value };
      keys.set(key, entry);
    }
  }
  return [...keys.values()];
}

export const syncRouter = createTRPCRouter({
  previewImport: projectProcedure
    .input(importInput)
    .mutation(async ({ ctx, input }) => {
      const keys = toUpsertKeys(
        input.files,
        ctx.project.locales.map((locale) => locale.code),
      );
      const plan = await planUpsert(ctx.db, {
        projectId: ctx.project.id,
        keys,
        overwrite: input.overwrite,
        branch: branchOrNull(input.branch),
      });
      return {
        keys: keys.length,
        keysCreated: plan.keysCreated,
        textsFilled: plan.textsFilled,
        textsReplaced: plan.textsReplaced,
        conflictCount: plan.conflicts.length,
        conflicts: plan.conflicts.slice(0, 20),
        edits: plan.edits.length,
        maxEdits: MAX_EDITS,
      };
    }),

  importFiles: projectProcedure
    .input(importInput.extend({ message: z.string().max(500).optional() }))
    .mutation(async ({ ctx, input }) => {
      const result = await upsertTexts(ctx.db, {
        projectId: ctx.project.id,
        actor: { userId: ctx.user.id, source: "web" },
        message: input.message,
        keys: toUpsertKeys(
          input.files,
          ctx.project.locales.map((locale) => locale.code),
        ),
        overwrite: input.overwrite,
        branch: branchOrNull(input.branch),
      });
      if (!result.ok) throw trpcError("BAD_REQUEST", result.message);
      return result.response;
    }),
});
