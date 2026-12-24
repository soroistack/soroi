import { isAuthError } from "@soroi/auth/errors";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { InvitePage } from "~/features/session/components/InvitePage";
import { getInvitee, inviteInfo } from "~/features/session/functions";
import { safeNext } from "~/features/session/safe-next";

export const Route = createFileRoute("/invite")({
  validateSearch: z.object({
    token: z.string().catch(""),
    next: z.string().optional().transform(safeNext),
    // A link that could not add the invited e-mail comes back here with ?error=<code>.
    error: z
      .string()
      .optional()
      .transform((value) => (isAuthError(value) ? value : undefined)),
  }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    const [info, invitee] = await Promise.all([
      inviteInfo({ data: { token: deps.token } }),
      getInvitee(),
    ]);
    return { info, invitee };
  },
  head: () => ({ meta: [{ title: "Invite · Soroi Account" }] }),
  component: InvitePage,
});
