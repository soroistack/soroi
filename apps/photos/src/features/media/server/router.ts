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
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ids = z.array(z.uuid()).min(1).max(5000);

export const mediaRouter = createTRPCRouter({
  timeline: memberProcedure.query(({ ctx }) => timeline(ctx.db, ctx.actor)),
  trash: memberProcedure.query(({ ctx }) => trash(ctx.db, ctx.actor)),
  places: memberProcedure.query(({ ctx }) => placed(ctx.db, ctx.actor)),
  memories: memberProcedure
    .input(z.object({ today: dayKey }))
    .query(({ ctx, input }) => memories(ctx.db, ctx.actor, input.today)),
  day: memberProcedure
    .input(z.object({ day: dayKey }))
    .query(({ ctx, input }) => onDay(ctx.db, ctx.actor, input.day)),
  search: memberProcedure
    .input(z.object({ q: z.string().max(200) }))
    .query(({ ctx, input }) => search(ctx.db, ctx.actor, input.q)),
  labelStats: memberProcedure.query(({ ctx }) => labelStats(ctx.db, ctx.actor)),
  get: memberProcedure
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) =>
      getDetail(ctx.db, ctx.actor, input.id, isUnlocked(ctx.actor)),
    ),
  setFavorite: memberProcedure
    .input(z.object({ ids, favorite: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setFavorite(ctx.db, ctx.actor, input.ids, input.favorite),
    ),
  trashItems: memberProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => moveToTrash(ctx.db, ctx.actor, input.ids)),
  restore: memberProcedure
    .input(z.object({ ids }))
    .mutation(({ ctx, input }) => restore(ctx.db, ctx.actor, input.ids)),
  deleteForever: memberProcedure
    .input(z.object({ ids: ids.optional() }))
    .mutation(({ ctx, input }) => deleteForever(ctx.db, ctx.actor, input.ids)),
  updateInfo: memberProcedure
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
