import type { Mailbox } from "~/features/mailbox/server/schema";
import { disconnectGoogle, googleReady } from "~/features/google/server/oauth";
import { confirmForwarding } from "~/features/inbound/server/forwarding";
import {
  forwardingOf,
  googleOf,
  inboundAddress,
  quotaBytes,
  usedBytes,
} from "~/features/mailbox/server/service";
import { createTRPCRouter, mailboxProcedure } from "~/platform/trpc";

function setup(box: Mailbox) {
  const google = googleOf(box);
  const forwarding = forwardingOf(box);
  return {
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
