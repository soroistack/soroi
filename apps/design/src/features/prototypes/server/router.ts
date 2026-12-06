import type { Viewer } from "~/features/prototypes/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  briefSchema,
  canEdit,
  createPrototypeSchema,
  htmlSchema,
  noteSchema,
  optionNameSchema,
  SHARE_ACCESS,
  titleSchema,
} from "~/features/prototypes/prototypes";
import {
  accessTo,
  copyPrototype,
  createPrototype,
  deleteOption,
  deletePrototype,
  duplicateOption,
  getOption,
  joinByToken,
  leavePrototype,
  listPrototypes,
  optionAccess,
  optionsOf,
  saveOption,
  setShare,
  shareByToken,
  sharesOf,
  updatePrototype,
} from "~/features/prototypes/server/service";
import {
  createTRPCRouter,
  protectedProcedure,
  publicProcedure,
  signedInProcedure,
  trpcError,
} from "~/platform/trpc";

type Need = "read" | "edit" | "owner";

async function requirePrototype(
  db: DbOrTx,
  prototypeId: string,
  who: Viewer,
  need: Need,
) {
  const found = await accessTo(db, prototypeId, who);
  if (!found) throw trpcError("NOT_FOUND", "Prototype not found.");
  if (need === "edit" && !canEdit(found.access))
    throw trpcError("FORBIDDEN", "You can only look at this prototype.");
  if (need === "owner" && found.access !== "owner")
    throw trpcError("FORBIDDEN", "Only its workspace can do that.");
  return found;
}

async function requireOption(
  db: DbOrTx,
  optionId: string,
  who: Viewer,
  need: Need,
) {
  const found = await optionAccess(db, optionId, who);
  if (!found) throw trpcError("NOT_FOUND", "Option not found.");
  return requirePrototype(db, found.prototype.id, who, need);
}

const idInput = z.object({ prototypeId: z.uuid() });
const optionInput = z.object({ optionId: z.uuid() });

export const prototypesRouter = createTRPCRouter({
  list: signedInProcedure.query(({ ctx }) => listPrototypes(ctx.db, ctx.who)),

  get: signedInProcedure.input(idInput).query(async ({ ctx, input }) => {
    const found = await requirePrototype(
      ctx.db,
      input.prototypeId,
      ctx.who,
      "read",
    );
    const [options, shares] = await Promise.all([
      optionsOf(ctx.db, [found.prototype.id]),
      found.access === "owner" ? sharesOf(ctx.db, found.prototype.id) : null,
    ]);
    return { ...found.prototype, access: found.access, options, shares };
  }),

  create: protectedProcedure
    .input(createPrototypeSchema)
    .mutation(({ ctx, input }) =>
      createPrototype(ctx.db, input, ctx.user.id, ctx.workspaceId),
    ),

  update: signedInProcedure
    .input(
      idInput.extend({
        title: titleSchema.optional(),
        brief: briefSchema.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requirePrototype(ctx.db, input.prototypeId, ctx.who, "edit");
      const { prototypeId, ...changes } = input;
      await updatePrototype(ctx.db, prototypeId, changes);
    }),

  delete: signedInProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requirePrototype(ctx.db, input.prototypeId, ctx.who, "owner");
    await deletePrototype(ctx.db, input.prototypeId);
  }),

  leave: signedInProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await leavePrototype(ctx.db, input.prototypeId, ctx.user.id);
  }),

  copy: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requirePrototype(
      ctx.db,
      input.prototypeId,
      { userId: ctx.user.id, workspaceId: ctx.workspaceId },
      "read",
    );
    const created = await copyPrototype(
      ctx.db,
      input.prototypeId,
      ctx.user.id,
      ctx.workspaceId,
    );
    if (!created) throw trpcError("NOT_FOUND", "Prototype not found.");
    return { id: created.id };
  }),

  option: signedInProcedure.input(optionInput).query(async ({ ctx, input }) => {
    const found = await requireOption(ctx.db, input.optionId, ctx.who, "read");
    const row = await getOption(ctx.db, input.optionId);
    if (!row) throw trpcError("NOT_FOUND", "Option not found.");
    return { ...row, access: found.access };
  }),

  saveOption: signedInProcedure
    .input(
      optionInput.extend({
        html: htmlSchema.optional(),
        name: optionNameSchema.optional(),
        note: noteSchema.optional(),
        baseVersion: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await requireOption(ctx.db, input.optionId, ctx.who, "edit");
      const { optionId, ...changes } = input;
      const result = await saveOption(ctx.db, optionId, changes, {
        userId: ctx.user.id,
      });
      if (!result.ok && result.reason === "missing")
        throw trpcError("NOT_FOUND", "Option not found.");
      return result.ok
        ? { ok: true as const, version: result.version }
        : { ok: false as const };
    }),

  duplicateOption: signedInProcedure
    .input(optionInput)
    .mutation(async ({ ctx, input }) => {
      await requireOption(ctx.db, input.optionId, ctx.who, "edit");
      const created = await duplicateOption(ctx.db, input.optionId, {
        userId: ctx.user.id,
      });
      if (!created)
        throw trpcError("BAD_REQUEST", "This prototype has no room left.");
      return created;
    }),

  deleteOption: signedInProcedure
    .input(optionInput)
    .mutation(async ({ ctx, input }) => {
      await requireOption(ctx.db, input.optionId, ctx.who, "edit");
      await deleteOption(ctx.db, input.optionId);
    }),

  setShare: signedInProcedure
    .input(idInput.extend({ access: z.enum(SHARE_ACCESS), on: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await requirePrototype(ctx.db, input.prototypeId, ctx.who, "owner");
      return setShare(
        ctx.db,
        input.prototypeId,
        input.access,
        input.on,
        ctx.user.id,
      );
    }),

  join: signedInProcedure
    .input(z.object({ token: z.string().max(64) }))
    .mutation(async ({ ctx, input }) => {
      const joined = await joinByToken(ctx.db, input.token, ctx.who);
      if (!joined) throw trpcError("NOT_FOUND", "This link no longer works.");
      return joined;
    }),

  // A share link for someone who is not signed in. It shows the options and their HTML, nothing else.
  shared: publicProcedure
    .input(z.object({ token: z.string().max(64) }))
    .query(async ({ ctx, input }) => {
      const found = await shareByToken(ctx.db, input.token);
      if (!found) throw trpcError("NOT_FOUND", "This link no longer works.");
      const options = await optionsOf(ctx.db, [found.prototype.id]);
      return {
        id: found.prototype.id,
        title: found.prototype.title,
        brief: found.prototype.brief,
        version: found.prototype.version,
        access: found.access,
        options,
      };
    }),

  sharedOption: publicProcedure
    .input(z.object({ token: z.string().max(64), optionId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const found = await shareByToken(ctx.db, input.token);
      const row = await getOption(ctx.db, input.optionId);
      if (!found || !row || row.prototypeId !== found.prototype.id)
        throw trpcError("NOT_FOUND", "Option not found.");
      return row;
    }),
});
