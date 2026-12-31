import { createFileRoute, redirect } from "@tanstack/react-router";
import { isChallenge } from "~/features/desktop/challenge";
import { DesktopConnectPage } from "~/features/desktop/components/DesktopConnectPage";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

type Search = { port: number; state: string; challenge: string };

export const Route = createFileRoute("/desktop")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const port = Number(search.port);
    const state = typeof search.state === "string" ? search.state : "";
    const challenge =
      typeof search.challenge === "string" ? search.challenge : "";
    return {
      port: Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : 0,
      state: /^[\w-]{16,64}$/.test(state) ? state : "",
      challenge: isChallenge(challenge) ? challenge : "",
    };
  },
  beforeLoad: async ({ location }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    const { workspace } = session;
    if (!workspace) throw redirect({ href: accountUrl("/welcome") });
    return { email: session.user.email, workspace };
  },
  head: () => ({
    meta: [
      { title: "Connect the desktop app · Soroi APIs" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: DesktopConnectPage,
});
