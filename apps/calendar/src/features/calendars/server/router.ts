import { memberColors } from "@soroi/suite";
import { z } from "zod/v4";
import { ACCESS_LEVELS } from "~/features/calendars/access";
import {
  calendarSharing,
  createCalendar,
  deleteCalendar,
  listCalendars,
  setListed,
  setNotesActive,
  setShare,
  updateCalendar,
} from "~/features/calendars/server/service";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

const colorIds = memberColors.map((color) => color.id) as [
  (typeof memberColors)[number]["id"],
  ...(typeof memberColors)[number]["id"][],
];

export const colorSchema = z.enum(colorIds);
const nameSchema = z
  .string()
  .trim()
  .min(1, "Give the calendar a name.")
  .max(80);
const calendarInput = z.object({ calendarId: z.uuid() });

export const calendarsRouter = createTRPCRouter({
  list: memberProcedure.query(({ ctx }) => listCalendars(ctx.db, ctx.actor)),

  create: memberProcedure
    .input(z.object({ name: nameSchema, color: colorSchema }))
    .mutation(({ ctx, input }) => createCalendar(ctx.db, ctx.actor, input)),

  update: memberProcedure
    .input(
      calendarInput.extend({
        name: nameSchema.optional(),
        color: colorSchema.optional(),
        workspaceAccess: z.enum(ACCESS_LEVELS).optional(),
      }),
    )
    .mutation(({ ctx, input: { calendarId, ...changes } }) =>
      updateCalendar(ctx.db, ctx.actor, calendarId, changes),
    ),

  remove: memberProcedure
    .input(calendarInput)
    .mutation(({ ctx, input }) =>
      deleteCalendar(ctx.db, ctx.actor, input.calendarId),
    ),

  sharing: memberProcedure
    .input(calendarInput)
    .query(({ ctx, input }) =>
      calendarSharing(ctx.db, ctx.actor, input.calendarId),
    ),

  setShare: memberProcedure
    .input(
      calendarInput.extend({ userId: z.uuid(), level: z.enum(ACCESS_LEVELS) }),
    )
    .mutation(({ ctx, input }) =>
      setShare(ctx.db, ctx.actor, input.calendarId, input.userId, input.level),
    ),

  setListed: memberProcedure
    .input(
      calendarInput.extend({
        listed: z.boolean(),
        active: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input: { calendarId, ...state } }) =>
      setListed(ctx.db, ctx.actor, calendarId, state),
    ),

  setNotesActive: memberProcedure
    .input(z.object({ active: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setNotesActive(ctx.db, ctx.actor, input.active),
    ),
});
