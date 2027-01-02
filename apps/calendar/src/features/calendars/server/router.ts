import { memberColors } from "@soroi/suite";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { ACCESS_LEVELS } from "~/features/calendars/access";
import {
  calendarSharing,
  createCalendar,
  deleteCalendar,
  listCalendars,
  setListed,
  setHolidays,
  setNotesActive,
  setShare,
  updateCalendar,
} from "~/features/calendars/server/service";
import { refreshFeedNow, subscribeFeed } from "~/features/feeds/server/service";
import { holidayCountries } from "~/features/holidays/server/holidays";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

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
  list: personProcedure.query(({ ctx }) => listCalendars(ctx.db, ctx.actor)),

  create: personProcedure
    .input(
      z.object({
        id: z.uuid().optional(),
        name: nameSchema,
        color: colorSchema,
      }),
    )
    .mutation(({ ctx, input }) => createCalendar(ctx.db, ctx.actor, input)),

  // A calendar from an iCal link. Its events come from the link and refresh on the server.
  subscribe: personProcedure
    .input(
      z.object({
        url: z.string().trim().min(1, "Paste a link.").max(2000),
        name: z.string().trim().max(80).optional(),
        color: colorSchema,
      }),
    )
    .mutation(({ ctx, input }) => subscribeFeed(ctx.db, ctx.actor, input)),

  refresh: personProcedure
    .input(calendarInput)
    .mutation(({ ctx, input }) =>
      refreshFeedNow(ctx.db, ctx.actor, input.calendarId),
    ),

  update: personProcedure
    .input(
      calendarInput.extend({
        name: nameSchema.optional(),
        color: colorSchema.optional(),
      }),
    )
    .mutation(({ ctx, input: { calendarId, ...changes } }) =>
      updateCalendar(ctx.db, ctx.actor, calendarId, changes),
    ),

  remove: personProcedure
    .input(calendarInput)
    .mutation(({ ctx, input }) =>
      deleteCalendar(ctx.db, ctx.actor, input.calendarId),
    ),

  sharing: personProcedure
    .input(calendarInput)
    .query(({ ctx, input }) =>
      calendarSharing(ctx.db, ctx.actor, input.calendarId),
    ),

  setShare: personProcedure
    .input(
      calendarInput.extend({ userId: z.uuid(), level: z.enum(ACCESS_LEVELS) }),
    )
    .mutation(({ ctx, input }) =>
      setShare(ctx.db, ctx.actor, input.calendarId, input.userId, input.level),
    ),

  setListed: personProcedure
    .input(
      calendarInput.extend({
        listed: z.boolean(),
        active: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input: { calendarId, ...state } }) =>
      setListed(ctx.db, ctx.actor, calendarId, state),
    ),

  setNotesActive: personProcedure
    .input(z.object({ active: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setNotesActive(ctx.db, ctx.actor, input.active),
    ),

  holidayCountries: personProcedure.query(() => holidayCountries()),

  setHolidays: personProcedure
    .input(
      z.object({
        country: z
          .string()
          .regex(/^[A-Z]{2}$/)
          .nullable()
          .optional(),
        active: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.country) {
        const known = await holidayCountries();
        // Without the list (the API is down) any code is taken; an unknown one only shows no days.
        if (
          known.length > 0 &&
          !known.some((row) => row.code === input.country)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "No holidays known for this country.",
          });
        }
      }
      await setHolidays(ctx.db, ctx.actor, input);
    }),
});
