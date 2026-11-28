import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { InvitePage } from "~/features/session/components/InvitePage";
import { getSession, inviteInfo } from "~/features/session/functions";

export const Route = createFileRoute("/invite")({
  validateSearch: z.object({ token: z.string().catch("") }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    const [info, session] = await Promise.all([
      inviteInfo({ data: { token: deps.token } }),
      getSession(),
    ]);
    return { info, signedInAs: session?.user.email ?? null };
  },
  head: () => ({ meta: [{ title: "Invite · Soroi Account" }] }),
  component: InvitePage,
});
