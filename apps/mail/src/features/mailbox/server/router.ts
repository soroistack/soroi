import type { Mailbox } from "~/features/mailbox/server/schema";
import { z } from "zod/v4";
import { disconnectGoogle, googleReady } from "~/features/google/server/oauth";
import { confirmForwarding } from "~/features/inbound/server/forwarding";
import {
  addMailbox,
  addressOf,
  forwardingOf,
  googleOf,
  inboundAddress,
  ownMailboxes,
  quotaBytes,
  removeMailbox,
  usedBytes,
} from "~/features/mailbox/server/service";
import { mailCounts } from "~/features/threads/server/service";
import {
  createTRPCRouter,
  mailboxProcedure,
  userProcedure,
} from "~/platform/trpc";

function setup(box: Mailbox) {
  const google = googleOf(box);
  const forwarding = forwardingOf(box);
  return {
    address: addressOf(box),
    inboundAddress: inboundAddress(box),
    lastInboundAt: box.lastInboundAt,
    forwarding: forwarding && {
      email: forwarding.email,
      code: forwarding.code,
      confirmed: forwarding.confirmed,
      hasLink: forwarding.link !== null,
    },
    google: google && {
      email: google.email,
      name: google.name,
      lost: box.googleLostAt !== null,
    },
    googleReady: googleReady(),
  };
}

export const mailboxRouter = createTRPCRouter({
  list: userProcedure.query(async ({ ctx }) =>
    Promise.all(
      (await ownMailboxes(ctx.db, ctx.user)).map(async (box) => {
        const { unread, messages } = await mailCounts(ctx.db, [box]);
        return {
          box: box.number,
          address: addressOf(box),
          unread,
          empty: messages === 0,
          sends: box.google !== null && box.googleLostAt === null,
        };
      }),
    ),
  ),
  add: userProcedure
    .input(z.object({ address: z.email("This is not an e-mail address.") }))
    .mutation(async ({ ctx, input }) => ({
      box: (await addMailbox(ctx.db, ctx.user, input.address)).number,
    })),
  remove: mailboxProcedure.mutation(({ ctx }) =>
    removeMailbox(ctx.db, ctx.mailbox),
  ),
  setup: mailboxProcedure.query(({ ctx }) => setup(ctx.mailbox)),
  storage: mailboxProcedure.query(async ({ ctx }) => ({
    used: await usedBytes(ctx.db, ctx.mailbox),
    quota: quotaBytes(),
  })),
  confirmForwarding: mailboxProcedure.mutation(({ ctx }) =>
    confirmForwarding(ctx.db, ctx.mailbox),
  ),
  disconnectGoogle: mailboxProcedure.mutation(({ ctx }) =>
    disconnectGoogle(ctx.mailbox),
  ),
});
