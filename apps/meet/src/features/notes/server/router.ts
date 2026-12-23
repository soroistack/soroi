import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  addLine,
  alwaysTranscribes,
  callById,
  deleteCall,
  lastLines,
  meetingNotes,
  setAlwaysTranscribe,
  setCallSwitch,
} from "~/features/notes/server/service";
import { readTicket, signTicket } from "~/features/notes/server/ticket";
import { env } from "~/platform/env";
import {
  createTRPCRouter,
  memberProcedure,
  publicProcedure,
  userProcedure,
} from "~/platform/trpc";

// For everyone in a call, guests too. room.join gives the ticket.
const callProcedure = publicProcedure
  .input(z.object({ ticket: z.string().max(1000) }))
  .use(({ input, next }) => {
    const ticket = readTicket(input.ticket);
    if (ticket?.kind !== "person")
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "Join the meeting again.",
      });
    return next({ ctx: { ticket } });
  });

export const notesRouter = createTRPCRouter({
  live: callProcedure.query(async ({ ctx }) => {
    const row = await callById(ctx.db, ctx.ticket.callId);
    return {
      transcriptOn: row.transcriptOn,
      boardOn: row.boardOn,
      board: row.boardOn ? row.board : null,
    };
  }),
  lines: callProcedure.query(({ ctx }) =>
    lastLines(ctx.db, ctx.ticket.callId, 200),
  ),
  say: callProcedure
    .input(z.object({ text: z.string().trim().min(1).max(2000) }))
    .mutation(({ ctx, input }) =>
      addLine(ctx.db, ctx.ticket.callId, {
        speaker: ctx.ticket.name,
        text: input.text,
      }),
    ),
  setTranscript: callProcedure
    .input(z.object({ on: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setCallSwitch(ctx.db, ctx.ticket.callId, { transcriptOn: input.on }),
    ),
  setBoard: callProcedure
    .input(z.object({ on: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setCallSwitch(ctx.db, ctx.ticket.callId, { boardOn: input.on }),
    ),
  // An MCP address for this call only, for an AI without Soroi MCP.
  agentLink: callProcedure.query(({ ctx }) => ({
    url: `${env.BASE_URL}/mcp/${signTicket({ kind: "agent", callId: ctx.ticket.callId, name: ctx.ticket.name })}`,
  })),
  always: userProcedure.query(({ ctx }) =>
    alwaysTranscribes(ctx.db, ctx.user.id),
  ),
  setAlways: userProcedure
    .input(z.object({ on: z.boolean() }))
    .mutation(({ ctx, input }) =>
      setAlwaysTranscribe(ctx.db, ctx.user.id, input.on),
    ),
  ofMeeting: memberProcedure
    .input(z.object({ meetingId: z.uuid() }))
    .query(({ ctx, input }) =>
      meetingNotes(ctx.db, ctx.actor, input.meetingId),
    ),
  removeCall: memberProcedure
    .input(z.object({ callId: z.uuid() }))
    .mutation(({ ctx, input }) => deleteCall(ctx.db, ctx.actor, input.callId)),
});
