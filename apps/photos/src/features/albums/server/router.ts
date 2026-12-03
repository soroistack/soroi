import { z } from "zod/v4";
import {
  addToAlbum,
  ALBUM_ACCESS,
  createAlbum,
  deleteAlbum,
  getAlbum,
  listAlbums,
  removeFromAlbum,
  setSharing,
  sharedAlbum,
  updateAlbum,
} from "~/features/albums/server/service";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
} from "~/platform/trpc";

const ids = z.array(z.uuid()).max(5000);

export const albumsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listAlbums(ctx.db, ctx.actor)),
  get: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) => getAlbum(ctx.db, ctx.actor, input.id)),
  create: memberProcedure
    .input(z.object({ title: z.string().max(120), mediaIds: ids.optional() }))
    .mutation(({ ctx, input }) =>
      createAlbum(ctx.db, ctx.actor, input.title, input.mediaIds),
    ),
  add: memberProcedure
    .input(z.object({ id: z.uuid(), mediaIds: ids.min(1) }))
    .mutation(({ ctx, input }) =>
      addToAlbum(ctx.db, ctx.actor, input.id, input.mediaIds),
    ),
  remove: memberProcedure
    .input(z.object({ id: z.uuid(), mediaIds: ids.min(1) }))
    .mutation(({ ctx, input }) =>
      removeFromAlbum(ctx.db, ctx.actor, input.id, input.mediaIds),
    ),
  update: memberProcedure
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
  setSharing: memberProcedure
    .input(
      z.object({
        id: z.uuid(),
        workspaceAccess: z.enum(ALBUM_ACCESS).optional(),
        link: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      setSharing(ctx.db, ctx.actor, input.id, input),
    ),
  delete: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) => deleteAlbum(ctx.db, ctx.actor, input.id)),
  shared: publicProcedure
    .input(z.object({ token: z.string().min(10).max(64) }))
    .query(({ ctx, input }) => sharedAlbum(ctx.db, input.token)),
});
