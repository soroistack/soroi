import { createFileRoute, redirect } from "@tanstack/react-router";
import { DesktopConnectPage } from "~/features/desktop/components/DesktopConnectPage";
import { isChallenge } from "~/features/mobile/challenge";
import { getSession } from "~/features/session/functions";
import { accountLoginUrl, accountUrl } from "~/platform/account-links";

type Search = {
  port: number;
  state: string;
  challenge: string;
  spaces?: "all";
};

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
      ...(search.spaces === "all" ? { spaces: "all" as const } : {}),
    };
  },
  beforeLoad: async ({ location, search }) => {
    const session = await getSession();
    if (!session) throw redirect({ href: accountLoginUrl(location.href) });
    const { workspace } = session;
    if (!workspace && !search.spaces)
      throw redirect({ href: accountUrl("/welcome") });
    return { email: session.user.email, workspace };
  },
  head: () => ({
    meta: [
      { title: "Connect the desktop app · Soroi Chat" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: DesktopConnectPage,
});
