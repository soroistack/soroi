import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  languageInputSchema,
  NEW_LANGUAGE,
} from "~/features/languages/language";
import {
  createLanguage,
  deleteLanguage,
  getLanguage,
  listLanguages,
  updateLanguage,
} from "~/features/languages/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const languageId = z.object({ languageId: z.uuid() });

export const languagesRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) =>
    listLanguages(ctx.db, ctx.workspace.id),
  ),

  get: memberProcedure.input(languageId).query(async ({ ctx, input }) => {
    const row = await getLanguage(ctx.db, ctx.workspace.id, input.languageId);
    if (!row)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "No such design language.",
      });
    return row;
  }),

  // Starts from defaults. The editor changes it from there.
  create: memberProcedure.mutation(({ ctx }) =>
    createLanguage(ctx.db, ctx.workspace.id, NEW_LANGUAGE),
  ),

  update: memberProcedure
    .input(languageId.extend({ language: languageInputSchema }))
    .mutation(async ({ ctx, input }) => {
      const row = await updateLanguage(
        ctx.db,
        ctx.workspace.id,
        input.languageId,
        input.language,
      );
      if (!row)
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No such design language.",
        });
    }),

  delete: memberProcedure
    .input(languageId)
    .mutation(({ ctx, input }) =>
      deleteLanguage(ctx.db, ctx.workspace.id, input.languageId),
    ),
});
