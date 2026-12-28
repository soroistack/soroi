import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { oneLine } from "~/features/meetings/meeting-input";
import { isInRoom } from "~/features/room/server/livekit";
import {
  addLine,
  callById,
  deleteCall,
  isHost,
  meetingSummaries,
  saveSettings,
  setSummary,
  settingsOf,
  workingAgent,
} from "~/features/summary/server/service";
import { readTicket } from "~/features/summary/server/ticket";
import { isSpeechLanguage } from "~/features/summary/speech";
import { auth } from "~/platform/auth";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
  userProcedure,
} from "~/platform/trpc";

const language = z.string().refine(isSpeechLanguage, "Pick a language.");

// For everyone in a call, guests too. room.join gives the ticket.
const callProcedure = publicProcedure
  .input(z.object({ ticket: z.string().max(1000) }))
  .use(async ({ ctx, input, next }) => {
    const ticket = readTicket(input.ticket);
    if (!ticket)
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Join the meeting again.",
      });
    const row = await callById(ctx.db, ticket.callId);
    return next({ ctx: { ticket, row } });
  });

// What the AI writes is for the people of the meeting's workspace. It covers the whole call, so a
// guest would read what was said before they came.
const hostProcedure = callProcedure.use(async ({ ctx, next }) => {
  const user = await auth.user();
  if (!user || !(await isHost(ctx.db, ctx.row, user.id)))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the host's workspace can do this.",
    });
  return next();
});

export const summaryRouter = createTRPCRouter({
  live: callProcedure.query(({ ctx: { row } }) => ({
    on: row.summaryOn === true,
    language: row.language,
    agent: workingAgent(row),
  })),
  say: callProcedure
    .input(
      z.object({ text: z.string().overwrite(oneLine).trim().min(1).max(2000) }),
    )
    .mutation(async ({ ctx, input }) => {
      // Null means LiveKit does not answer. Then the words count, so an outage loses nothing.
      if ((await isInRoom(ctx.row.meetingId, ctx.ticket.identity)) === false)
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "You are not in this call.",
        });
      await addLine(ctx.db, ctx.row.id, {
        speaker: ctx.ticket.name,
        text: input.text,
      });
    }),
  written: hostProcedure.query(({ ctx: { row } }) => ({
    summary: row.summary,
    board: row.board ?? [],
  })),
  set: hostProcedure
    .input(
      z.object({ on: z.boolean().optional(), language: language.optional() }),
    )
    .mutation(({ ctx, input }) =>
      setSummary(ctx.db, ctx.row.id, {
        summaryOn: input.on,
        language: input.language,
      }),
    ),
  settings: userProcedure.query(({ ctx }) => settingsOf(ctx.db, ctx.user.id)),
  saveSettings: userProcedure
    .input(z.object({ always: z.boolean(), language }))
    .mutation(({ ctx, input }) => saveSettings(ctx.db, ctx.user.id, input)),
  ofMeeting: memberProcedure
    .input(z.object({ meetingId: z.uuid() }))
    .query(({ ctx, input }) =>
      meetingSummaries(ctx.db, ctx.actor, input.meetingId),
    ),
  removeCall: memberProcedure
    .input(z.object({ callId: z.uuid() }))
    .mutation(({ ctx, input }) => deleteCall(ctx.db, ctx.actor, input.callId)),
});
