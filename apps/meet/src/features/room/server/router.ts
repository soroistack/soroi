import { randomBytes } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { CODE_PATTERN } from "~/features/meetings/code";
import { guestName, meetingTitle } from "~/features/meetings/meeting-input";
import { markJoined, meetingByCode } from "~/features/meetings/server/service";
import { memberRole } from "~/features/members/server/members";
import { joinToken } from "~/features/room/server/livekit";
import {
  joinCall,
  NO_SETTINGS,
  settingsOf,
} from "~/features/summary/server/service";
import { signTicket } from "~/features/summary/server/ticket";
import { auth } from "~/platform/auth";
import { env } from "~/platform/env";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

const code = z.string().regex(CODE_PATTERN);

const MISSING = "This meeting does not exist. Check the link.";

// Who opens the link: a member of the meeting's workspace, someone else with an account, or a guest.
// A personal call has no workspace, so everyone with an account counts as a member.
async function viewerOf(db: DbOrTx, workspaceId: string) {
  const user = await auth.user();
  if (!user) return null;
  const member =
    workspaceId === PERSONAL_SPACE ||
    (await memberRole(db, workspaceId, user.id)) !== null;
  return {
    id: user.id,
    name: user.name?.trim() || user.email,
    member,
  };
}

// Public on purpose: the link is the key to a meeting, and guests have no account.
export const roomRouter = createTRPCRouter({
  lookup: publicProcedure
    .input(z.object({ code }))
    .query(async ({ ctx, input }) => {
      const row = await meetingByCode(ctx.db, input.code);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: MISSING });
      const viewer = await viewerOf(ctx.db, row.workspaceId);
      return {
        code: row.code,
        title: meetingTitle(row),
        startsAt: row.startsAt,
        endsAt: row.endsAt,
        viewer,
      };
    }),
  join: publicProcedure
    .input(z.object({ code, name: guestName }))
    .mutation(async ({ ctx, input }) => {
      const row = await meetingByCode(ctx.db, input.code);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: MISSING });
      const viewer = await viewerOf(ctx.db, row.workspaceId);
      // A random part lets one person join from two tabs or devices. LiveKit drops an older
      // connection with the same identity.
      const identity = `${viewer?.id ?? "guest"}-${randomBytes(4).toString("hex")}`;
      const guest = !viewer?.member;
      const token = joinToken({
        meetingId: row.id,
        identity,
        name: input.name,
        guest,
      });
      const answer = { serverUrl: env.LIVEKIT_URL, token, identity };
      // The AI summary belongs to a meeting. A call from Soroi Chat has none.
      if (row.fromChat) return { ...answer, ticket: null };
      const settings = viewer?.member
        ? await settingsOf(ctx.db, viewer.id)
        : null;
      const { id: callId } = await joinCall(
        ctx.db,
        row.id,
        settings ?? NO_SETTINGS,
      );
      await markJoined(ctx.db, row.id);
      return {
        ...answer,
        ticket: signTicket({
          callId,
          identity,
          // Guests pick any name, so the AI must see who is one.
          name: guest ? `${input.name} (guest)` : input.name,
        }),
      };
    }),
});
