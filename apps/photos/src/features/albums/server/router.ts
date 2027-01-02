import { z } from "zod/v4";
import {
  addToAlbum,
  albumSharing,
  createAlbum,
  deleteAlbum,
  getAlbum,
  listAlbums,
  removeFromAlbum,
  setLink,
  setShare,
  SHARE_LEVELS,
  sharedAlbum,
  updateAlbum,
} from "~/features/albums/server/service";
import {
  createTRPCRouter,
  personProcedure,
  publicProcedure,
} from "~/platform/trpc";

const ids = z.array(z.uuid()).max(5000);

export const albumsRouter = createTRPCRouter({
  list: personProcedure.query(({ ctx }) => listAlbums(ctx.db, ctx.actor)),
  get: personProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) => getAlbum(ctx.db, ctx.actor, input.id)),
  create: personProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        title: z.string().max(120),
        mediaIds: ids.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      createAlbum(ctx.db, ctx.actor, input.title, input.mediaIds, input.id),
    ),
  add: personProcedure
    .input(z.object({ id: z.uuid(), mediaIds: ids.min(1) }))
    .mutation(({ ctx, input }) =>
      addToAlbum(ctx.db, ctx.actor, input.id, input.mediaIds),
    ),
  remove: personProcedure
    .input(z.object({ id: z.uuid(), mediaIds: ids.min(1) }))
    .mutation(({ ctx, input }) =>
      removeFromAlbum(ctx.db, ctx.actor, input.id, input.mediaIds),
    ),
  update: personProcedure
    .input(
      z.object({
        id: z.uuid(),
        title: z.string().max(120).optional(),
        coverId: z.uuid().nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateAlbum(ctx.db, ctx.actor, input.id, input),
    ),
  sharing: personProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) => albumSharing(ctx.db, ctx.actor, input.id)),
  setShare: personProcedure
    .input(
      z.object({
        id: z.uuid(),
        userId: z.uuid(),
        level: z.enum(SHARE_LEVELS),
      }),
    )
    .mutation(({ ctx, input }) =>
      setShare(ctx.db, ctx.actor, input.id, input.userId, input.level),
    ),
  setLink: personProcedure
    .input(z.object({ id: z.uuid(), link: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setLink(ctx.db, ctx.actor, input.id, input.link),
    ),
  delete: personProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteAlbum(ctx.db, ctx.actor, input.id)),
  shared: publicProcedure
    .input(z.object({ token: z.string().min(10).max(64) }))
    .query(({ ctx, input }) => sharedAlbum(ctx.db, input.token)),
});
