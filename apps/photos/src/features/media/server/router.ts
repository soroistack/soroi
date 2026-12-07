import { z } from "zod/v4";
import {
  deleteForever,
  getDetail,
  labelStats,
  memories,
  moveToTrash,
  onDay,
  placed,
  restore,
  search,
  setFavorite,
  timeline,
  trash,
  updateInfo,
} from "~/features/media/server/service";
import { isUnlocked } from "~/features/private/server/unlock-cookie";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ids = z.array(z.uuid()).min(1).max(5000);

export const mediaRouter = createTRPCRouter({
  timeline: personProcedure.query(({ ctx }) => timeline(ctx.db, ctx.actor)),
  trash: personProcedure.query(({ ctx }) => trash(ctx.db, ctx.actor)),
  places: personProcedure.query(({ ctx }) => placed(ctx.db, ctx.actor)),
  memories: personProcedure
    .input(z.object({ today: dayKey }))
    .query(({ ctx, input }) => memories(ctx.db, ctx.actor, input.today)),
  day: personProcedure
    .input(z.object({ day: dayKey }))
    .query(({ ctx, input }) => onDay(ctx.db, ctx.actor, input.day)),
  search: personProcedure
    .input(z.object({ q: z.string().max(200) }))
    .query(({ ctx, input }) => search(ctx.db, ctx.actor, input.q)),
  labelStats: personProcedure.query(({ ctx }) => labelStats(ctx.db, ctx.actor)),
  get: personProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) =>
      getDetail(ctx.db, ctx.actor, input.id, isUnlocked(ctx.actor)),
    ),
  setFavorite: personProcedure
    .input(z.object({ ids, favorite: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setFavorite(ctx.db, ctx.actor, input.ids, input.favorite),
    ),
  trashItems: personProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => moveToTrash(ctx.db, ctx.actor, input.ids)),
  restore: personProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => restore(ctx.db, ctx.actor, input.ids)),
  deleteForever: personProcedure
    .input(z.object({ ids: ids.optional() }))
    .mutation(({ ctx, input }) => deleteForever(ctx.db, ctx.actor, input.ids)),
  updateInfo: personProcedure
    .input(
      z.object({
        id: z.uuid(),
        description: z.string().max(2000).optional(),
        labels: z.array(z.string().max(60)).max(40).optional(),
        place: z.string().max(200).nullable().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateInfo(ctx.db, ctx.actor, input.id, input),
    ),
});
