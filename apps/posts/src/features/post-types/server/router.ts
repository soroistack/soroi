import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { designSpecSchema, normalizeSpec } from "~/features/designs/spec";
import { getLanguage } from "~/features/languages/server/service";
import {
  createPostType,
  deletePostType,
  listPostTypes,
} from "~/features/post-types/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const postTypesRouter = createTRPCRouter({
  // With languageId: what a post in that language can start from. Without: all of them.
  list: memberProcedure
    .input(z.object({ languageId: z.uuid().nullable().optional() }))
    .query(({ ctx, input }) =>
      listPostTypes(ctx.db, ctx.workspace.id, input.languageId),
    ),

  // Saves the design as the editor shows it, as a post type of a design language (or of none).
  save: memberProcedure
    .input(
      z.object({
        name: z.string().trim().min(1, "Name the post type.").max(40),
        languageId: z.uuid().nullable(),
        spec: designSpecSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (
        input.languageId &&
        !(await getLanguage(ctx.db, ctx.workspace.id, input.languageId))
      ) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No such design language.",
        });
      }
      const row = await createPostType(ctx.db, {
        workspaceId: ctx.workspace.id,
        languageId: input.languageId,
        name: input.name,
        spec: normalizeSpec(input.spec),
      });
      return { id: row.id };
    }),

  delete: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      deletePostType(ctx.db, ctx.workspace.id, input.id),
    ),
});
