import type { Viewer } from "~/features/prototypes/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import { canEdit, SHARE_ACCESS } from "~/features/prototypes/prototypes";
import {
  accessTo,
  copyPrototype,
  deletePrototype,
  joinByToken,
  leavePrototype,
  listPrototypes,
  screensOf,
  setShare,
  shareByToken,
  sharesOf,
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

const idInput = z.object({ prototypeId: z.uuid() });

export const prototypesRouter = createTRPCRouter({
  list: signedInProcedure.query(async ({ ctx }) => {
    const { own, shared } = await listPrototypes(ctx.db, ctx.who);
    const lean = ({ styles: _styles, ...row }: (typeof own)[number]) => row;
    return { own: own.map(lean), shared: shared.map(lean) };
  }),

  get: signedInProcedure.input(idInput).query(async ({ ctx, input }) => {
    const found = await requirePrototype(
      ctx.db,
      input.prototypeId,
      ctx.who,
      "read",
    );
    const [screens, shares] = await Promise.all([
      screensOf(ctx.db, [found.prototype.id]),
      found.access === "owner" ? sharesOf(ctx.db, found.prototype.id) : null,
    ]);
    const { styles: _styles, ...board } = found.prototype;
    return { ...board, access: found.access, screens, shares };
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

  // A share link for someone who is not signed in. It shows the board, nothing else.
  shared: publicProcedure
    .input(z.object({ token: z.string().max(64) }))
    .query(async ({ ctx, input }) => {
      const found = await shareByToken(ctx.db, input.token);
      if (!found) throw trpcError("NOT_FOUND", "This link no longer works.");
      const screens = await screensOf(ctx.db, [found.prototype.id]);
      return {
        id: found.prototype.id,
        title: found.prototype.title,
        brief: found.prototype.brief,
        version: found.prototype.version,
        componentsVersion: found.prototype.componentsVersion,
        access: found.access,
        screens,
      };
    }),
});
